# Control de stock (React + Vite + Supabase)

## 1. Base de datos
En Supabase → SQL Editor, ejecutá en orden:
1. `supabase/schema.sql` (tablas y datos de prueba)
2. `supabase/policies_and_functions.sql` (perfil automático, RLS y funciones `registrar_movimiento`, `confirmar_llegada` y `cambiar_estado_equipo`)

Si ya tenías la base creada con una versión anterior, ejecutá solo `supabase/migracion_estados.sql` (y `supabase/product_delete_policy.sql` si aún no lo hiciste).

## 2. Usuario
1. Authentication → Users → *Add user* (email + contraseña, marcá "Auto confirm").
2. Convertilo en admin (SQL Editor):
   ```sql
   update public.perfiles set rol = 'admin' where id = (select id from auth.users where email = 'TU_EMAIL');
   ```
3. Recomendado: desactivá "Allow new users to sign up" (la app no tiene registro público).

## 3. Variables de entorno
Copiá `.env.example` a `.env` y completá `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (Project Settings → API).

## 4. Ejecutar
```bash
npm install
npm run dev
```

## Roles
- **admin**: crea productos, categorías y depósitos, y registra movimientos.
- **operario**: consulta stock y registra movimientos.

## Cómo funcionan los movimientos
Todo cambio de stock pasa por la función SQL `registrar_movimiento` (transaccional): valida usuario, depósitos y stock, y actualiza equipos/consumibles junto con el historial. Si algo falla, no se guarda nada.
- **Ingreso**: serializados (por número de serie, MAC opcional) o consumibles (cantidad) → suma al depósito destino.
- **Egreso**: serializados pasan a estado `instalado`; consumibles descuentan del origen.
- **Traslado**: cambia el depósito del equipo o mueve cantidad entre depósitos.

## Solución de problemas
**"Could not find the function public.registrar_movimiento ... in the schema cache"**: la función no existe en la base.
Verificá con:
```sql
select proname, pg_get_function_arguments(oid) from pg_proc where proname = 'registrar_movimiento';
```
Si no devuelve filas, ejecutá `supabase/policies_and_functions.sql` completo (es re-ejecutable). Si devuelve una fila, corré `notify pgrst, 'reload schema';`.

## Traslados y estados de equipos
- Un **traslado** queda *En viaje*: los equipos pasan a `en_transito` y los consumibles se descuentan del origen. Al tocar **Marcar llegada** en Movimientos, los equipos quedan *Libres* en el depósito destino y los consumibles se suman allí.
- Estados de equipo: **Libre** (verde), **Instalado** (amarillo), **Quemado** (rojo) y **En viaje** (azul). Se cambian tocando el equipo en Stock o en el detalle del depósito.
