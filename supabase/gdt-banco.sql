-- ════════════════════════════════════════════════════════════════════
-- Gran DT · banco de 4 suplentes (uno por puesto) y obligatorio
-- Correr una vez en Supabase → SQL Editor → New query → Run.
-- Requiere gdt.sql y gdt-borrador.sql (se puede correr más de una vez).
--
-- Antes eran 3 suplentes (ARQ, DEF y uno de MED/DEL) y el equipo se podía
-- guardar con el banco vacío, lo que dejaba gastar más plata en los 11.
-- Ahora son 4 (arquero, defensor, mediocampista y delantero) y sin el
-- banco completo no se guarda, ni en una fecha ni el equipo de pretemporada.
-- ════════════════════════════════════════════════════════════════════

-- Los equipos viejos (3 suplentes) siguen valiendo; los nuevos llevan 4
alter table public.gdt_equipos drop constraint if exists gdt_equipos_suplentes_check;
alter table public.gdt_equipos drop constraint if exists gdt_equipos_suplentes_len;
alter table public.gdt_equipos add constraint gdt_equipos_suplentes_len
  check (array_length(suplentes, 1) in (3, 4));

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
  if coalesce(array_length(p_titulares, 1), 0) <> 11 or coalesce(array_length(p_suplentes, 1), 0) <> 4
     or array_position(v_todos, null) is not null
     or exists (select 1 from unnest(v_todos) x where btrim(x) = '') then
    raise exception 'El equipo tiene que tener 11 titulares y los 4 suplentes (uno por puesto)';
  end if;
  if (select count(distinct x) from unnest(v_todos) x) <> 15 then raise exception 'Hay jugadores repetidos'; end if;
  if not (p_capitan = any (p_titulares)) then raise exception 'El capitán tiene que ser titular'; end if;
  if p_costo > 100 then raise exception 'Te pasaste del presupuesto de 100 millones'; end if;

  insert into public.gdt_jornadas (jornada, cierre) values (p_jornada, p_cierre) on conflict (jornada) do nothing;
  select cierre into v_cierre from public.gdt_jornadas where jornada = p_jornada;
  if now() >= v_cierre then raise exception 'Esta fecha ya cerró'; end if;

  select * into v_prev from public.gdt_equipos
    where user_id = auth.uid() and jornada < p_jornada order by jornada desc limit 1;
  if found then
    select count(*) into v_cambios from unnest(v_todos) x where not (x = any (v_prev.titulares || v_prev.suplentes));
    -- El suplente que se suma al pasar de 3 a 4 no cuenta como cambio
    if array_length(v_prev.suplentes, 1) = 3 then v_cambios := greatest(v_cambios - 1, 0); end if;
    if v_cambios > 3 then raise exception 'Solo podés hacer 3 cambios por fecha (hiciste %)', v_cambios; end if;
  end if;

  insert into public.gdt_equipos (user_id, jornada, formacion, titulares, suplentes, capitan, costo)
    values (auth.uid(), p_jornada, p_formacion, p_titulares, p_suplentes, p_capitan, p_costo)
    on conflict (user_id, jornada) do update set formacion = excluded.formacion, titulares = excluded.titulares,
      suplentes = excluded.suplentes, capitan = excluded.capitan, costo = excluded.costo, actualizado = now();
  return v_cambios;
end $$;

-- Equipo de pretemporada: también completo (11 + 4, sin vacíos). Los que ya
-- están guardados incompletos quedan como están hasta que los vuelvan a guardar.
alter table public.gdt_borradores drop constraint if exists gdt_borradores_completo;
alter table public.gdt_borradores add constraint gdt_borradores_completo check (
  jsonb_array_length(equipo -> 'titulares') = 11
  and jsonb_array_length(equipo -> 'suplentes') = 4
  and not jsonb_path_exists(equipo, '$.titulares[*] ? (@ == null || @ == "")')
  and not jsonb_path_exists(equipo, '$.suplentes[*] ? (@ == null || @ == "")')
) not valid;
