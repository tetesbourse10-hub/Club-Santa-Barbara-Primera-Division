-- ════════════════════════════════════════════════════════════════════
-- Etapa 4 · Prode
-- Correr una vez en Supabase → SQL Editor → New query → Run.
-- Requiere schema.sql y permisos.sql.
--
-- Reglas:
--  · Se pronostica el resultado de cada partido de Primera A y B (torneo
--    y copas). Se puede cargar y cambiar hasta la hora de inicio.
--  · 3 puntos por resultado exacto, 1 por acertar quién gana (o el empate).
--    Los puntos los calcula la página con los resultados de la planilla.
--  · Los pronósticos de los demás se ven recién cuando empieza el partido.
--  · Ligas privadas: cualquiera crea una y comparte el código para que
--    se sumen otros.
-- ════════════════════════════════════════════════════════════════════

-- Partidos que ya tienen pronósticos y su hora de inicio. La primera
-- persona que pronostica un partido registra la hora de la planilla; un
-- admin la puede corregir si se reprograma.
create table if not exists public.prode_partidos (
  partido_id text primary key,                      -- 'a-2027-03-14' = equipo + fecha
  equipo     text not null check (equipo in ('a', 'b')),
  fecha      date not null,
  kickoff    timestamptz not null,
  rival      text,
  torneo     text,
  check (partido_id = equipo || '-' || to_char(fecha, 'YYYY-MM-DD'))
);

create table if not exists public.prode_pronosticos (
  partido_id text not null references public.prode_partidos (partido_id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  gf         smallint not null check (gf between 0 and 30),   -- goles de Santa Bárbara
  gc         smallint not null check (gc between 0 and 30),   -- goles del rival
  creado     timestamptz not null default now(),
  primary key (partido_id, user_id)
);

create table if not exists public.prode_ligas (
  id      bigint generated always as identity primary key,
  nombre  text not null check (char_length(nombre) between 2 and 40),
  codigo  text not null unique,
  creador uuid not null references auth.users (id) on delete cascade,
  creado  timestamptz not null default now()
);

create table if not exists public.prode_miembros (
  liga_id bigint not null references public.prode_ligas (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  unido   timestamptz not null default now(),
  primary key (liga_id, user_id)
);

alter table public.prode_partidos    enable row level security;
alter table public.prode_pronosticos enable row level security;
alter table public.prode_ligas       enable row level security;
alter table public.prode_miembros    enable row level security;

-- ¿Soy miembro de esta liga? (security definer para no entrar en bucle con RLS)
create or replace function public.prode_soy_miembro(p_liga bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.prode_miembros where liga_id = p_liga and user_id = auth.uid());
$$;

drop policy if exists "ver partidos" on public.prode_partidos;
create policy "ver partidos" on public.prode_partidos for select using (true);

-- Pronósticos: el propio siempre; los de los demás desde que empezó el partido
drop policy if exists "ver pronosticos" on public.prode_pronosticos;
create policy "ver pronosticos" on public.prode_pronosticos for select using (
  user_id = auth.uid()
  or exists (select 1 from public.prode_partidos p where p.partido_id = prode_pronosticos.partido_id and p.kickoff <= now())
);

drop policy if exists "ver mis ligas" on public.prode_ligas;
create policy "ver mis ligas" on public.prode_ligas for select to authenticated using (public.prode_soy_miembro(id));
drop policy if exists "ver miembros" on public.prode_miembros;
create policy "ver miembros" on public.prode_miembros for select to authenticated using (public.prode_soy_miembro(liga_id));

-- Cargar o cambiar un pronóstico (todo pasa por acá)
create or replace function public.prode_pronosticar(
  p_partido text, p_equipo text, p_fecha date, p_kickoff timestamptz,
  p_rival text, p_torneo text, p_gf int, p_gc int
) returns void
language plpgsql security definer set search_path = public as $$
declare v_kick timestamptz;
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión para jugar'; end if;
  if p_partido <> p_equipo || '-' || to_char(p_fecha, 'YYYY-MM-DD') then raise exception 'Partido inválido'; end if;
  if (p_kickoff at time zone 'America/Argentina/Buenos_Aires')::date <> p_fecha then raise exception 'Horario inválido'; end if;
  if p_gf < 0 or p_gc < 0 or p_gf > 30 or p_gc > 30 then raise exception 'Resultado inválido'; end if;

  insert into public.prode_partidos (partido_id, equipo, fecha, kickoff, rival, torneo)
    values (p_partido, p_equipo, p_fecha, p_kickoff, left(p_rival, 60), left(p_torneo, 60))
    on conflict (partido_id) do nothing;
  select kickoff into v_kick from public.prode_partidos where partido_id = p_partido;
  if now() >= v_kick then raise exception 'El partido ya empezó'; end if;

  insert into public.prode_pronosticos (partido_id, user_id, gf, gc)
    values (p_partido, auth.uid(), p_gf, p_gc)
    on conflict (partido_id, user_id) do update set gf = excluded.gf, gc = excluded.gc, creado = now();
end $$;

-- Ligas privadas
create or replace function public.prode_crear_liga(p_nombre text) returns text
language plpgsql security definer set search_path = public as $$
declare v_cod text; v_id bigint; v_n int;
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión'; end if;
  select count(*) into v_n from public.prode_ligas where creador = auth.uid();
  if v_n >= 10 then raise exception 'Llegaste al máximo de 10 ligas creadas'; end if;
  loop
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
      into v_cod from generate_series(1, 6);
    exit when not exists (select 1 from public.prode_ligas where codigo = v_cod);
  end loop;
  insert into public.prode_ligas (nombre, codigo, creador) values (trim(p_nombre), v_cod, auth.uid()) returning id into v_id;
  insert into public.prode_miembros (liga_id, user_id) values (v_id, auth.uid());
  return v_cod;
end $$;

create or replace function public.prode_unirse_liga(p_codigo text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión'; end if;
  select id into v_id from public.prode_ligas where codigo = upper(trim(p_codigo));
  if v_id is null then raise exception 'No existe una liga con ese código'; end if;
  insert into public.prode_miembros (liga_id, user_id) values (v_id, auth.uid()) on conflict do nothing;
  return v_id;
end $$;

create or replace function public.prode_salir_liga(p_liga bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.prode_miembros where liga_id = p_liga and user_id = auth.uid();
  -- si la liga quedó vacía, se borra
  delete from public.prode_ligas l where l.id = p_liga and not exists (select 1 from public.prode_miembros m where m.liga_id = p_liga);
end $$;

-- Admin: corregir la hora de inicio de un partido reprogramado
create or replace function public.prode_cambiar_horario(p_partido text, p_kickoff timestamptz) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo un admin puede cambiar horarios'; end if;
  update public.prode_partidos set kickoff = p_kickoff where partido_id = p_partido;
end $$;

-- Admin: borrar un partido y todos sus pronósticos (por ejemplo, el de prueba)
create or replace function public.prode_borrar_partido(p_partido text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo un admin puede borrar partidos'; end if;
  delete from public.prode_partidos where partido_id = p_partido;
end $$;

-- Permisos de acceso (las escrituras pasan solo por las funciones)
grant select on public.prode_partidos, public.prode_pronosticos to anon, authenticated;
grant select on public.prode_ligas, public.prode_miembros to authenticated;
revoke execute on function public.prode_pronosticar(text, text, date, timestamptz, text, text, int, int) from public, anon;
revoke execute on function public.prode_crear_liga(text) from public, anon;
revoke execute on function public.prode_unirse_liga(text) from public, anon;
revoke execute on function public.prode_salir_liga(bigint) from public, anon;
revoke execute on function public.prode_cambiar_horario(text, timestamptz) from public, anon;
revoke execute on function public.prode_borrar_partido(text) from public, anon;
grant execute on function public.prode_pronosticar(text, text, date, timestamptz, text, text, int, int) to authenticated;
grant execute on function public.prode_crear_liga(text) to authenticated;
grant execute on function public.prode_unirse_liga(text) to authenticated;
grant execute on function public.prode_salir_liga(bigint) to authenticated;
grant execute on function public.prode_cambiar_horario(text, timestamptz) to authenticated;
grant execute on function public.prode_borrar_partido(text) to authenticated;
grant execute on function public.prode_soy_miembro(bigint) to authenticated;
