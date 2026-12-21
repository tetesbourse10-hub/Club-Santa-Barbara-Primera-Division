-- ════════════════════════════════════════════════════════════════════
-- Prode · todos los partidos de la liga (A y B)
-- Correr una vez en Supabase → SQL Editor → New query → Run.
-- Requiere prode.sql (se puede correr más de una vez sin problema).
--
-- Además de los partidos de Santa Bárbara, se pueden pronosticar los
-- demás partidos de cada fecha de Primera A y B (los que se cargan en
-- Fixture_A / Fixture_B de la planilla de posiciones).
--  · Esos partidos no tienen día ni hora: toda la fecha cierra a la hora
--    del partido de Santa Bárbara de esa fecha, en esa categoría.
--  · En prode_pronosticos, para estos partidos gf = goles del local y
--    gc = goles del visitante (en los de Santa Bárbara siguen siendo
--    goles de Santa Bárbara y del rival).
--  · Rankings: Santa Bárbara, toda la A, toda la B y A + B (los arma la
--    página con los mismos pronósticos).
-- ════════════════════════════════════════════════════════════════════

alter table public.prode_partidos add column if not exists tipo text not null default 'csb';
alter table public.prode_partidos add column if not exists local text;
alter table public.prode_partidos add column if not exists visitante text;

-- El id de los partidos de liga es distinto: 'a-l-2027-03-14-geba-azul-la-plata'
do $$
declare r record;
begin
  for r in select conname from pg_constraint
           where conrelid = 'public.prode_partidos'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%to_char%' loop
    execute format('alter table public.prode_partidos drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.prode_partidos drop constraint if exists prode_partidos_tipo_check;
alter table public.prode_partidos add constraint prode_partidos_tipo_check check (tipo in ('csb', 'liga'));
alter table public.prode_partidos add constraint prode_partidos_id_check check (
  (tipo = 'csb'  and partido_id = equipo || '-' || to_char(fecha, 'YYYY-MM-DD'))
  or (tipo = 'liga' and partido_id like equipo || '-l-' || to_char(fecha, 'YYYY-MM-DD') || '-%')
);

-- Cargar o cambiar el pronóstico de un partido de la liga
create or replace function public.prode_pronosticar_liga(
  p_partido text, p_equipo text, p_fecha date, p_kickoff timestamptz,
  p_local text, p_visitante text, p_torneo text, p_gl int, p_gv int
) returns void
language plpgsql security definer set search_path = public as $$
declare v_kick timestamptz; v_csb timestamptz;
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión para jugar'; end if;
  if p_equipo not in ('a', 'b') then raise exception 'Partido inválido'; end if;
  if p_partido not like p_equipo || '-l-' || to_char(p_fecha, 'YYYY-MM-DD') || '-%' then raise exception 'Partido inválido'; end if;
  if (p_kickoff at time zone 'America/Argentina/Buenos_Aires')::date <> p_fecha then raise exception 'Horario inválido'; end if;
  if p_gl < 0 or p_gv < 0 or p_gl > 30 or p_gv > 30 then raise exception 'Resultado inválido'; end if;

  -- Si el partido de Santa Bárbara de esa fecha ya está registrado, manda su horario
  select kickoff into v_csb from public.prode_partidos
    where partido_id = p_equipo || '-' || to_char(p_fecha, 'YYYY-MM-DD');

  insert into public.prode_partidos (partido_id, equipo, fecha, kickoff, rival, torneo, tipo, local, visitante)
    values (p_partido, p_equipo, p_fecha, coalesce(v_csb, p_kickoff), left(p_visitante, 60), left(p_torneo, 60), 'liga', left(p_local, 60), left(p_visitante, 60))
    on conflict (partido_id) do nothing;
  select kickoff into v_kick from public.prode_partidos where partido_id = p_partido;
  if now() >= v_kick then raise exception 'El partido ya empezó'; end if;

  insert into public.prode_pronosticos (partido_id, user_id, gf, gc)
    values (p_partido, auth.uid(), p_gl, p_gv)
    on conflict (partido_id, user_id) do update set gf = excluded.gf, gc = excluded.gc, creado = now();
end $$;

-- Admin: al cambiar el horario de un partido de Santa Bárbara, se mueve
-- también el cierre del resto de esa fecha
create or replace function public.prode_cambiar_horario(p_partido text, p_kickoff timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare v_eq text; v_fecha date;
begin
  if not public.es_admin() then raise exception 'Solo un admin puede cambiar horarios'; end if;
  update public.prode_partidos set kickoff = p_kickoff where partido_id = p_partido
    returning equipo, fecha into v_eq, v_fecha;
  if v_eq is not null then
    update public.prode_partidos set kickoff = p_kickoff
      where tipo = 'liga' and equipo = v_eq and fecha = v_fecha;
  end if;
end $$;

revoke execute on function public.prode_pronosticar_liga(text, text, date, timestamptz, text, text, text, int, int) from public, anon;
grant execute on function public.prode_pronosticar_liga(text, text, date, timestamptz, text, text, text, int, int) to authenticated;
