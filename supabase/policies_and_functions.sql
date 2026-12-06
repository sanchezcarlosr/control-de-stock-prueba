-- Ejecutar DESPUÉS de schema.sql, en el SQL Editor de Supabase.

-- ========== Perfil automático al crear un usuario en Auth ==========
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, nombre)
  values (new.id, coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Usuarios que ya existían antes del trigger:
insert into public.perfiles (id, nombre)
select id, split_part(email, '@', 1) from auth.users
on conflict (id) do nothing;

-- ========== Helper de rol ==========
create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and rol = 'admin' and activo);
$$;
revoke all on function public.es_admin() from public, anon;
grant execute on function public.es_admin() to authenticated;

-- ========== RLS ==========
alter table public.perfiles enable row level security;
alter table public.depositos enable row level security;
alter table public.categorias enable row level security;
alter table public.productos enable row level security;
alter table public.equipos_serializados enable row level security;
alter table public.stock_consumibles enable row level security;
alter table public.movimientos enable row level security;
alter table public.detalle_movimientos enable row level security;

-- Lectura para usuarios autenticados
drop policy if exists "authenticated read deposits" on public.depositos;
create policy "authenticated read deposits" on public.depositos for select to authenticated using (true);
drop policy if exists "authenticated read categories" on public.categorias;
create policy "authenticated read categories" on public.categorias for select to authenticated using (true);
drop policy if exists "authenticated read products" on public.productos;
create policy "authenticated read products" on public.productos for select to authenticated using (true);
drop policy if exists "authenticated read serialized equipment" on public.equipos_serializados;
create policy "authenticated read serialized equipment" on public.equipos_serializados for select to authenticated using (true);
drop policy if exists "authenticated read consumable stock" on public.stock_consumibles;
create policy "authenticated read consumable stock" on public.stock_consumibles for select to authenticated using (true);
drop policy if exists "authenticated read movements" on public.movimientos;
create policy "authenticated read movements" on public.movimientos for select to authenticated using (true);
drop policy if exists "authenticated read movement details" on public.detalle_movimientos;
create policy "authenticated read movement details" on public.detalle_movimientos for select to authenticated using (true);
drop policy if exists "user reads own profile" on public.perfiles;
create policy "user reads own profile" on public.perfiles for select to authenticated using (id = auth.uid());
drop policy if exists "admin reads all profiles" on public.perfiles;
create policy "admin reads all profiles" on public.perfiles for select to authenticated using (public.es_admin());

-- Escritura de catálogo: solo admins (depósitos, categorías, productos)
drop policy if exists "admin insert deposits" on public.depositos;
create policy "admin insert deposits" on public.depositos for insert to authenticated with check (public.es_admin());
drop policy if exists "admin update deposits" on public.depositos;
create policy "admin update deposits" on public.depositos for update to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists "admin insert categories" on public.categorias;
create policy "admin insert categories" on public.categorias for insert to authenticated with check (public.es_admin());
drop policy if exists "admin insert products" on public.productos;
create policy "admin insert products" on public.productos for insert to authenticated with check (public.es_admin());
drop policy if exists "admin update products" on public.productos;
create policy "admin update products" on public.productos for update to authenticated using (public.es_admin()) with check (public.es_admin());

-- Eliminar productos: solo admins (la base igual lo rechaza si tiene existencias o movimientos asociados)
drop policy if exists "admin delete products" on public.productos;
create policy "admin delete products" on public.productos for delete to authenticated using (public.es_admin());

-- Stock, equipos y movimientos NO tienen políticas de escritura: solo se modifican vía registrar_movimiento().

-- ========== Función transaccional ==========
create or replace function public.registrar_movimiento(
  p_tipo text,
  p_id_deposito_origen bigint,
  p_id_deposito_destino bigint,
  p_observaciones text,
  p_items jsonb
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_mov bigint;
  v_item jsonb;
  v_prod public.productos%rowtype;
  v_equipo public.equipos_serializados%rowtype;
  v_cant numeric;
  v_id_equipo bigint;
  v_serie text;
  v_filas int;
begin
  if v_uid is null then raise exception 'No autenticado'; end if;
  if not exists (select 1 from public.perfiles where id = v_uid and activo) then
    raise exception 'Tu usuario no tiene un perfil activo';
  end if;
  if p_tipo not in ('ingreso', 'egreso', 'traslado') then raise exception 'Tipo de movimiento inválido'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El movimiento debe incluir al menos un artículo';
  end if;

  if p_tipo = 'ingreso' then p_id_deposito_origen := null; end if;
  if p_tipo = 'egreso' then p_id_deposito_destino := null; end if;
  if p_tipo in ('egreso', 'traslado') and p_id_deposito_origen is null then raise exception 'Falta el depósito de origen'; end if;
  if p_tipo in ('ingreso', 'traslado') and p_id_deposito_destino is null then raise exception 'Falta el depósito de destino'; end if;
  if p_tipo = 'traslado' and p_id_deposito_origen = p_id_deposito_destino then raise exception 'El origen y el destino deben ser distintos'; end if;
  if p_id_deposito_origen is not null and not exists (select 1 from public.depositos where id = p_id_deposito_origen) then raise exception 'Depósito de origen inexistente'; end if;
  if p_id_deposito_destino is not null and not exists (select 1 from public.depositos where id = p_id_deposito_destino) then raise exception 'Depósito de destino inexistente'; end if;

  insert into public.movimientos (tipo_movimiento, id_deposito_origen, id_deposito_destino, id_usuario, observaciones, estado)
  values (p_tipo, p_id_deposito_origen, p_id_deposito_destino, v_uid, nullif(btrim(coalesce(p_observaciones, '')), ''),
    case when p_tipo = 'traslado' then 'en_viaje' else 'completado' end)
  returning id into v_mov;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_cant := coalesce((v_item->>'cantidad')::numeric, 1);
    if v_cant <= 0 then raise exception 'La cantidad debe ser mayor a 0'; end if;

    select * into v_prod from public.productos where id = (v_item->>'id_producto')::bigint;
    if not found then raise exception 'Producto inexistente'; end if;

    if v_prod.es_serializado then
      v_cant := 1;
      if p_tipo = 'ingreso' then
        v_serie := btrim(coalesce(v_item->>'numero_serie', ''));
        if v_serie = '' then raise exception 'Falta el número de serie de "%"', v_prod.nombre; end if;
        begin
          insert into public.equipos_serializados (id_producto, id_deposito_actual, numero_serie, direccion_mac)
          values (v_prod.id, p_id_deposito_destino, v_serie, nullif(btrim(coalesce(v_item->>'direccion_mac', '')), ''))
          returning id into v_id_equipo;
        exception when unique_violation then
          raise exception 'El número de serie "%" ya está registrado', v_serie;
        end;
      else
        v_id_equipo := (v_item->>'id_equipo')::bigint;
        if v_id_equipo is null then raise exception 'Falta seleccionar el equipo de "%"', v_prod.nombre; end if;
        select * into v_equipo from public.equipos_serializados where id = v_id_equipo for update;
        if not found then raise exception 'Equipo inexistente'; end if;
        if v_equipo.id_producto <> v_prod.id then raise exception 'El equipo % no corresponde al producto indicado', v_equipo.numero_serie; end if;
        if v_equipo.id_deposito_actual <> p_id_deposito_origen then raise exception 'El equipo % no está en el depósito de origen', v_equipo.numero_serie; end if;
        if v_equipo.estado <> 'disponible' then raise exception 'El equipo % no está disponible (estado: %)', v_equipo.numero_serie, v_equipo.estado; end if;

        if p_tipo = 'egreso' then
          update public.equipos_serializados set estado = 'instalado', actualizado_en = now() where id = v_id_equipo;
        else
          update public.equipos_serializados set estado = 'en_transito', actualizado_en = now() where id = v_id_equipo;
        end if;
      end if;
      insert into public.detalle_movimientos (id_movimiento, id_producto, id_equipo, cantidad)
      values (v_mov, v_prod.id, v_id_equipo, 1);
    else
      if p_tipo in ('egreso', 'traslado') then
        update public.stock_consumibles set cantidad_actual = cantidad_actual - v_cant
        where id_producto = v_prod.id and id_deposito = p_id_deposito_origen and cantidad_actual >= v_cant;
        get diagnostics v_filas = row_count;
        if v_filas = 0 then raise exception 'Stock insuficiente de "%" en el depósito de origen', v_prod.nombre; end if;
      end if;
      if p_tipo = 'ingreso' then
        insert into public.stock_consumibles (id_producto, id_deposito, cantidad_actual)
        values (v_prod.id, p_id_deposito_destino, v_cant)
        on conflict (id_producto, id_deposito)
        do update set cantidad_actual = public.stock_consumibles.cantidad_actual + excluded.cantidad_actual;
      end if;
      insert into public.detalle_movimientos (id_movimiento, id_producto, id_equipo, cantidad)
      values (v_mov, v_prod.id, null, v_cant);
    end if;
  end loop;

  return v_mov;
end $$;

revoke all on function public.registrar_movimiento(text, bigint, bigint, text, jsonb) from public, anon;
grant execute on function public.registrar_movimiento(text, bigint, bigint, text, jsonb) to authenticated;

-- ========== Traslados: confirmar llegada ==========
create or replace function public.confirmar_llegada(p_id_movimiento bigint)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_mov public.movimientos%rowtype;
  v_det record;
  v_filas int;
begin
  if v_uid is null then raise exception 'No autenticado'; end if;
  if not exists (select 1 from public.perfiles where id = v_uid and activo) then
    raise exception 'Tu usuario no tiene un perfil activo';
  end if;

  select * into v_mov from public.movimientos where id = p_id_movimiento for update;
  if not found then raise exception 'Movimiento inexistente'; end if;
  if v_mov.tipo_movimiento <> 'traslado' or v_mov.estado <> 'en_viaje' then
    raise exception 'Este movimiento no está en viaje';
  end if;

  for v_det in
    select d.id_producto, d.id_equipo, d.cantidad, p.es_serializado
    from public.detalle_movimientos d
    join public.productos p on p.id = d.id_producto
    where d.id_movimiento = p_id_movimiento
  loop
    if v_det.es_serializado then
      update public.equipos_serializados
        set id_deposito_actual = v_mov.id_deposito_destino, estado = 'disponible', actualizado_en = now()
      where id = v_det.id_equipo and estado = 'en_transito';
      get diagnostics v_filas = row_count;
      if v_filas = 0 then raise exception 'Un equipo del traslado no está en estado "en viaje"'; end if;
    else
      insert into public.stock_consumibles (id_producto, id_deposito, cantidad_actual)
      values (v_det.id_producto, v_mov.id_deposito_destino, v_det.cantidad)
      on conflict (id_producto, id_deposito)
      do update set cantidad_actual = public.stock_consumibles.cantidad_actual + excluded.cantidad_actual;
    end if;
  end loop;

  update public.movimientos
    set estado = 'recibido', fecha_llegada = now(), id_usuario_recepcion = v_uid
  where id = p_id_movimiento;
end $$;

revoke all on function public.confirmar_llegada(bigint) from public, anon;
grant execute on function public.confirmar_llegada(bigint) to authenticated;

-- ========== Cambiar estado de un equipo (libre / instalado / quemado) ==========
create or replace function public.cambiar_estado_equipo(p_id_equipo bigint, p_estado text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_actual text;
begin
  if v_uid is null then raise exception 'No autenticado'; end if;
  if not exists (select 1 from public.perfiles where id = v_uid and activo) then
    raise exception 'Tu usuario no tiene un perfil activo';
  end if;
  if p_estado not in ('disponible', 'instalado', 'fallado') then raise exception 'Estado inválido'; end if;

  select estado into v_actual from public.equipos_serializados where id = p_id_equipo for update;
  if not found then raise exception 'Equipo inexistente'; end if;
  if v_actual = 'en_transito' then
    raise exception 'El equipo está en viaje; confirmá primero la llegada del traslado';
  end if;

  update public.equipos_serializados set estado = p_estado, actualizado_en = now() where id = p_id_equipo;
end $$;

revoke all on function public.cambiar_estado_equipo(bigint, text) from public, anon;
grant execute on function public.cambiar_estado_equipo(bigint, text) to authenticated;

-- ========== Después de crear tu primer usuario en Authentication > Users ==========
-- update public.perfiles set rol = 'admin' where id = (select id from auth.users where email = 'TU_EMAIL');

-- Recargar la caché de la API (PostgREST) para que vea la función nueva
notify pgrst, 'reload schema';
