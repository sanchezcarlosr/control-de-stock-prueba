-- Eliminar productos: solo admins (la base igual lo rechaza si tiene existencias o movimientos asociados)
drop policy if exists "admin delete products" on public.productos;
create policy "admin delete products" on public.productos for delete to authenticated using (public.es_admin());

notify pgrst, 'reload schema';
