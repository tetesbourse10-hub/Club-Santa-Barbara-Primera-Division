-- ════════════════════════════════════════════════════════════════════
-- Nombre del equipo del Gran DT, equipos a la vista y beneficios para
-- los jugadores verificados.
-- Correr una vez en Supabase → SQL Editor → New query → Run.
-- Requiere schema.sql, gdt.sql, gdt-borrador.sql y figura.sql
-- (se puede correr más de una vez sin problema).
-- ════════════════════════════════════════════════════════════════════

-- ── Perfiles: nombre del equipo del Gran DT y ficha editable ──────────
alter table public.perfiles add column if not exists gdt_nombre text;
alter table public.perfiles add column if not exists apodo text;
alter table public.perfiles add column if not exists camiseta int;
alter table public.perfiles add column if not exists frase text;
alter table public.perfiles drop constraint if exists perfiles_extra_check;
alter table public.perfiles add constraint perfiles_extra_check check (
  (gdt_nombre is null or char_length(gdt_nombre) <= 30)
  and (apodo is null or char_length(apodo) <= 30)
  and (camiseta is null or camiseta between 0 and 99)
  and (frase is null or char_length(frase) <= 120)
);

-- La ficha editable (apodo, número, frase) es solo de jugadores verificados;
-- y nadie se puede poner "jugador" solo (eso lo hace un admin).
create or replace function public.perfiles_proteger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then
    new.jugador := old.jugador;
  end if;
  if new.jugador is null then
    new.apodo := null; new.camiseta := null; new.frase := null;
  end if;
  new.actualizado := now();
  return new;
end $$;

-- ── Gran DT: los equipos guardados se ven siempre ─────────────────────
drop policy if exists "ver equipos" on public.gdt_equipos;
create policy "ver equipos" on public.gdt_equipos for select using (true);

drop policy if exists "ver borradores" on public.gdt_borradores;
create policy "ver borradores" on public.gdt_borradores for select using (true);
grant select on public.gdt_borradores to anon, authenticated;

-- ── Figura del partido: los votos del plantel se cuentan aparte ───────
create or replace view public.figura_conteo as
  select v.partido_id, v.equipo, v.fecha, max(v.rival) as rival, v.jugador, count(*)::int as votos,
         count(*) filter (where p.jugador is not null)::int as votos_plantel
  from public.figura_votos v
  left join public.perfiles p on p.id = v.user_id
  group by v.partido_id, v.equipo, v.fecha, v.jugador;
grant select on public.figura_conteo to anon, authenticated;
