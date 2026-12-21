-- ════════════════════════════════════════════════════════════════════
-- Etapa 5 · Gran DT
-- Correr una vez en Supabase → SQL Editor → New query → Run.
-- Requiere schema.sql, permisos.sql y prode.sql (usa las mismas ligas).
--
-- Reglas:
--  · Equipo de 11 titulares + 3 suplentes (1 arquero, 1 defensor y 1 de
--    mitad de cancha para adelante), con jugadores de Primera A y B.
--  · Presupuesto de 100 millones. Los precios los calcula la página con
--    las estadísticas de cada jugador.
--  · Una "fecha" es la semana de lunes a domingo. El equipo se cierra
--    cuando empieza el primer partido de la semana.
--  · Hasta 3 cambios por fecha respecto del equipo anterior (el primer
--    equipo se arma libre). Capitán con puntos dobles.
--  · El equipo se mantiene de una fecha a la otra si no lo cambiás.
--  · Los equipos de los demás se ven cuando cierra la fecha.
-- ════════════════════════════════════════════════════════════════════

create table if not exists public.gdt_jornadas (
  jornada date primary key,              -- lunes de la semana
  cierre  timestamptz not null,
  check (extract(isodow from jornada) = 1)
);

create table if not exists public.gdt_equipos (
  user_id    uuid not null references auth.users (id) on delete cascade,
  jornada    date not null references public.gdt_jornadas (jornada) on delete cascade,
  formacion  text not null check (formacion in ('4-4-2','4-3-3','3-5-2','3-4-3','5-3-2','4-5-1','5-4-1')),
  titulares  text[] not null check (array_length(titulares, 1) = 11),
  suplentes  text[] not null check (array_length(suplentes, 1) = 3),
  capitan    text not null,
  costo      numeric(5,1) not null,
  actualizado timestamptz not null default now(),
  primary key (user_id, jornada)
);

alter table public.gdt_jornadas enable row level security;
alter table public.gdt_equipos  enable row level security;

drop policy if exists "ver jornadas" on public.gdt_jornadas;
create policy "ver jornadas" on public.gdt_jornadas for select using (true);

-- Mi equipo siempre; los de los demás cuando cerró esa fecha
drop policy if exists "ver equipos" on public.gdt_equipos;
create policy "ver equipos" on public.gdt_equipos for select using (
  user_id = auth.uid()
  or exists (select 1 from public.gdt_jornadas j where j.jornada = gdt_equipos.jornada and j.cierre <= now())
);

create or replace function public.gdt_guardar(
  p_jornada date, p_cierre timestamptz, p_formacion text,
  p_titulares text[], p_suplentes text[], p_capitan text, p_costo numeric
) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_cierre timestamptz;
  v_prev public.gdt_equipos;
  v_todos text[] := p_titulares || p_suplentes;
  v_cambios int := 0;
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión para jugar'; end if;
  if extract(isodow from p_jornada) <> 1 then raise exception 'Fecha inválida'; end if;
  if (p_cierre at time zone 'America/Argentina/Buenos_Aires')::date not between p_jornada and p_jornada + 6 then
    raise exception 'Horario de cierre inválido';
  end if;
  if coalesce(array_length(p_titulares, 1), 0) <> 11 or coalesce(array_length(p_suplentes, 1), 0) <> 3 then
    raise exception 'El equipo tiene que tener 11 titulares y 3 suplentes';
  end if;
  if (select count(distinct x) from unnest(v_todos) x) <> 14 then raise exception 'Hay jugadores repetidos'; end if;
  if not (p_capitan = any (p_titulares)) then raise exception 'El capitán tiene que ser titular'; end if;
  if p_costo > 100 then raise exception 'Te pasaste del presupuesto de 100 millones'; end if;

  insert into public.gdt_jornadas (jornada, cierre) values (p_jornada, p_cierre) on conflict (jornada) do nothing;
  select cierre into v_cierre from public.gdt_jornadas where jornada = p_jornada;
  if now() >= v_cierre then raise exception 'Esta fecha ya cerró'; end if;

  -- Cambios respecto del último equipo de una fecha anterior
  select * into v_prev from public.gdt_equipos
    where user_id = auth.uid() and jornada < p_jornada order by jornada desc limit 1;
  if found then
    select count(*) into v_cambios from unnest(v_todos) x where not (x = any (v_prev.titulares || v_prev.suplentes));
    if v_cambios > 3 then raise exception 'Solo podés hacer 3 cambios por fecha (hiciste %)', v_cambios; end if;
  end if;

  insert into public.gdt_equipos (user_id, jornada, formacion, titulares, suplentes, capitan, costo)
    values (auth.uid(), p_jornada, p_formacion, p_titulares, p_suplentes, p_capitan, p_costo)
    on conflict (user_id, jornada) do update set formacion = excluded.formacion, titulares = excluded.titulares,
      suplentes = excluded.suplentes, capitan = excluded.capitan, costo = excluded.costo, actualizado = now();
  return v_cambios;
end $$;

-- Admin: corregir el cierre de una fecha
create or replace function public.gdt_cambiar_cierre(p_jornada date, p_cierre timestamptz) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo un admin puede cambiar el cierre'; end if;
  update public.gdt_jornadas set cierre = p_cierre where jornada = p_jornada;
end $$;

-- Admin: borrar una fecha y sus equipos (por ejemplo, la de prueba)
create or replace function public.gdt_borrar_jornada(p_jornada date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo un admin puede borrar fechas'; end if;
  delete from public.gdt_jornadas where jornada = p_jornada;
end $$;

grant select on public.gdt_jornadas, public.gdt_equipos to anon, authenticated;
revoke execute on function public.gdt_guardar(date, timestamptz, text, text[], text[], text, numeric) from public, anon;
revoke execute on function public.gdt_cambiar_cierre(date, timestamptz) from public, anon;
revoke execute on function public.gdt_borrar_jornada(date) from public, anon;
grant execute on function public.gdt_guardar(date, timestamptz, text, text[], text[], text, numeric) to authenticated;
grant execute on function public.gdt_cambiar_cierre(date, timestamptz) to authenticated;
grant execute on function public.gdt_borrar_jornada(date) to authenticated;
