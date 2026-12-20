-- ════════════════════════════════════════════════════════════════════
-- Club Santa Bárbara · Etapa 2: cuentas y perfiles
-- Pegar entero en Supabase → SQL Editor → Run. Se puede correr más de una
-- vez: todo usa "if not exists" / "or replace".
-- ════════════════════════════════════════════════════════════════════

-- ── Perfiles ──────────────────────────────────────────────────────────
-- Uno por cuenta. El nombre y la foto se muestran en rankings (prode, Gran
-- DT), así que cualquiera puede leerlos; cada uno edita solo el suyo.
create table if not exists public.perfiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  nombre       text not null default '' check (char_length(nombre) <= 60),
  foto_url     text,
  equipo       text not null default 'a' check (equipo in ('a', 'b')),
  -- Ficha del plantel vinculada (nombre exacto como figura en la página).
  -- Solo la pone un administrador al aprobar el pedido (ver trigger abajo).
  jugador      text,
  creado       timestamptz not null default now(),
  actualizado  timestamptz not null default now()
);
alter table public.perfiles enable row level security;

drop policy if exists "perfiles: lectura pública" on public.perfiles;
create policy "perfiles: lectura pública" on public.perfiles for select using (true);
drop policy if exists "perfiles: cada uno edita el suyo" on public.perfiles;
create policy "perfiles: cada uno edita el suyo" on public.perfiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- ── Administradores ───────────────────────────────────────────────────
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;
drop policy if exists "admins: cada uno ve si es admin" on public.admins;
create policy "admins: cada uno ve si es admin" on public.admins for select using (auth.uid() = user_id);

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Un usuario común no puede cambiarse "jugador" solo: si no es admin, el
-- valor queda como estaba.
create or replace function public.perfiles_proteger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then
    new.jugador := old.jugador;
  end if;
  new.actualizado := now();
  return new;
end $$;
drop trigger if exists perfiles_proteger on public.perfiles;
create trigger perfiles_proteger before update on public.perfiles
  for each row execute function public.perfiles_proteger();

-- Perfil automático al crear la cuenta (nombre y foto de Google si hay).
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, nombre, foto_url)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1), ''), 60),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists crear_perfil on auth.users;
create trigger crear_perfil after insert on auth.users
  for each row execute function public.crear_perfil();

-- ── Vincular cuenta con una ficha del plantel ─────────────────────────
create table if not exists public.vinculos (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  jugador    text not null check (char_length(jugador) <= 80),
  estado     text not null default 'pendiente' check (estado in ('pendiente', 'aprobado', 'rechazado')),
  creado     timestamptz not null default now(),
  revisado   timestamptz
);
create unique index if not exists vinculos_uno_pendiente on public.vinculos (user_id) where estado = 'pendiente';
alter table public.vinculos enable row level security;
drop policy if exists "vinculos: pedir el propio" on public.vinculos;
create policy "vinculos: pedir el propio" on public.vinculos for insert with check (auth.uid() = user_id and estado = 'pendiente');
drop policy if exists "vinculos: ver los propios o admin" on public.vinculos;
create policy "vinculos: ver los propios o admin" on public.vinculos for select using (auth.uid() = user_id or public.es_admin());
drop policy if exists "vinculos: admin resuelve" on public.vinculos;
create policy "vinculos: admin resuelve" on public.vinculos for update using (public.es_admin());

-- El admin aprueba o rechaza; al aprobar se completa el perfil.
create or replace function public.resolver_vinculo(p_id bigint, p_aprobar boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v public.vinculos;
begin
  if not public.es_admin() then raise exception 'Solo administradores'; end if;
  update public.vinculos set estado = case when p_aprobar then 'aprobado' else 'rechazado' end, revisado = now()
    where id = p_id and estado = 'pendiente' returning * into v;
  if v.id is null then return; end if;
  if p_aprobar then
    update public.perfiles set jugador = v.jugador where id = v.user_id;
  end if;
end $$;

-- ── Borrar la cuenta (lo exige Apple; desde Perfil) ───────────────────
create or replace function public.borrar_mi_cuenta() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from storage.objects where bucket_id = 'fotos-perfil' and (storage.foldername(name))[1] = auth.uid()::text;
  delete from auth.users where id = auth.uid();
end $$;

-- ── Fotos de perfil ───────────────────────────────────────────────────
-- Bucket público para leer; cada uno sube solo dentro de su carpeta (<id>/…).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-perfil', 'fotos-perfil', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "fotos: subir la propia" on storage.objects;
create policy "fotos: subir la propia" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos-perfil' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fotos: cambiar la propia" on storage.objects;
create policy "fotos: cambiar la propia" on storage.objects for update to authenticated
  using (bucket_id = 'fotos-perfil' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fotos: borrar la propia" on storage.objects;
create policy "fotos: borrar la propia" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos-perfil' and (storage.foldername(name))[1] = auth.uid()::text);

-- ── Hacerte administrador ─────────────────────────────────────────────
-- Después de entrar por primera vez con tu cuenta en la página, corré esto
-- (cambiando el mail por el tuyo):
--   insert into public.admins (user_id) select id from auth.users where email = 'TU_MAIL@gmail.com';
