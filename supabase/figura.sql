-- ════════════════════════════════════════════════════════════════════
-- Etapa 3 · Figura del partido
-- Correr una vez en Supabase → SQL Editor → New query → Run.
-- Requiere que ya estén schema.sql y permisos.sql.
--
-- Reglas:
--  · Votan solo cuentas con sesión iniciada. Un voto por cuenta y partido
--    (se puede cambiar mientras la votación está abierta).
--  · La votación se abre el día del partido y cierra a las 23:59 del
--    tercer día después (partido el sábado → cierra el martes a la noche).
--  · Un jugador verificado no puede votarse a sí mismo.
--  · Un admin puede reabrir la votación de un partido por un tiempo y
--    borrar los votos de un partido (por ejemplo, después de probar).
-- ════════════════════════════════════════════════════════════════════

create table if not exists public.figura_votos (
  partido_id text not null,            -- 'a-2027-03-14' = equipo + fecha
  user_id    uuid not null references auth.users (id) on delete cascade,
  equipo     text not null check (equipo in ('a', 'b')),
  fecha      date not null,
  rival      text,
  jugador    text not null check (char_length(jugador) between 2 and 80),
  creado     timestamptz not null default now(),
  primary key (partido_id, user_id)
);

-- Reaperturas manuales que hace un admin
create table if not exists public.figura_abiertas (
  partido_id text primary key,
  hasta      timestamptz not null
);

alter table public.figura_votos    enable row level security;
alter table public.figura_abiertas enable row level security;

-- Cada uno ve solo su propio voto (los totales salen de la vista de abajo)
drop policy if exists "ver mi voto" on public.figura_votos;
create policy "ver mi voto" on public.figura_votos for select to authenticated using (user_id = auth.uid());
drop policy if exists "votar" on public.figura_votos;
create policy "votar" on public.figura_votos for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "cambiar mi voto" on public.figura_votos;
create policy "cambiar mi voto" on public.figura_votos for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "ver reaperturas" on public.figura_abiertas;
create policy "ver reaperturas" on public.figura_abiertas for select using (true);

-- ¿Está abierta la votación de este partido ahora?
create or replace function public.figura_abierta(p_partido text, p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select (
      (now() at time zone 'America/Argentina/Buenos_Aires')::date between p_fecha and p_fecha + 3
    ) or exists (select 1 from public.figura_abiertas where partido_id = p_partido and hasta > now());
$$;

-- Controles al votar o cambiar el voto
create or replace function public.figura_validar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  if new.user_id is null then raise exception 'Tenés que iniciar sesión para votar'; end if;
  if new.partido_id <> new.equipo || '-' || to_char(new.fecha, 'YYYY-MM-DD') then
    raise exception 'Partido inválido';
  end if;
  if not public.figura_abierta(new.partido_id, new.fecha) then
    raise exception 'La votación de este partido está cerrada';
  end if;
  if exists (select 1 from public.perfiles where id = new.user_id and jugador = new.jugador) then
    raise exception 'No podés votarte a vos mismo';
  end if;
  new.creado := now();
  return new;
end $$;

drop trigger if exists figura_validar on public.figura_votos;
create trigger figura_validar before insert or update on public.figura_votos
  for each row execute function public.figura_validar();

-- Totales por partido y jugador (públicos, sin decir quién votó a quién)
create or replace view public.figura_conteo as
  select partido_id, equipo, fecha, max(rival) as rival, jugador, count(*)::int as votos
  from public.figura_votos
  group by partido_id, equipo, fecha, jugador;

-- Admin: reabrir la votación de un partido por X horas
create or replace function public.figura_reabrir(p_partido text, p_horas int default 48) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo un admin puede reabrir votaciones'; end if;
  insert into public.figura_abiertas (partido_id, hasta)
    values (p_partido, now() + make_interval(hours => greatest(1, least(p_horas, 168))))
    on conflict (partido_id) do update set hasta = excluded.hasta;
end $$;

-- Admin: cerrar ya una reapertura
create or replace function public.figura_cerrar(p_partido text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo un admin puede cerrar votaciones'; end if;
  delete from public.figura_abiertas where partido_id = p_partido;
end $$;

-- Admin: borrar todos los votos de un partido
create or replace function public.figura_reiniciar(p_partido text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo un admin puede borrar votos'; end if;
  delete from public.figura_votos where partido_id = p_partido;
end $$;

-- Permisos de acceso
grant select on public.figura_conteo to anon, authenticated;
grant select on public.figura_abiertas to anon, authenticated;
grant select, insert, update on public.figura_votos to authenticated;
grant execute on function public.figura_abierta(text, date) to anon, authenticated;
grant execute on function public.figura_reabrir(text, int) to authenticated;
grant execute on function public.figura_cerrar(text) to authenticated;
grant execute on function public.figura_reiniciar(text) to authenticated;
revoke execute on function public.figura_reabrir(text, int) from anon;
revoke execute on function public.figura_cerrar(text) from anon;
revoke execute on function public.figura_reiniciar(text) from anon;
