-- Permisos de acceso a las tablas (correr una vez en Supabase → SQL Editor).
-- Las reglas de quién ve/cambia cada fila ya las ponen las políticas (RLS)
-- de schema.sql; esto solo habilita que la página pueda consultar las tablas.
grant usage on schema public to anon, authenticated;
grant select on public.perfiles to anon, authenticated;
grant insert, update, delete on public.perfiles to authenticated;
grant select, insert, update, delete on public.vinculos to authenticated;
grant select on public.admins to authenticated;
grant execute on function public.es_admin() to anon, authenticated;
grant execute on function public.resolver_vinculo(bigint, boolean) to authenticated;
grant execute on function public.borrar_mi_cuenta() to authenticated;
