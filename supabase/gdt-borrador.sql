-- ════════════════════════════════════════════════════════════════════
-- Gran DT · equipo guardado aunque no haya una fecha abierta
-- Correr una vez en Supabase → SQL Editor → New query → Run.
-- Requiere gdt.sql (se puede correr más de una vez sin problema).
--
-- Antes, el equipo solo se guardaba dentro de una fecha abierta: en la
-- pretemporada lo armabas, cerrabas la página y se perdía. Ahora cada uno
-- tiene un borrador propio (puede estar incompleto) que se guarda con el
-- botón "Guardar equipo" y se carga solo cuando volvés. Cuando abre una
-- fecha, ese borrador aparece listo para guardarlo en la fecha.
-- ════════════════════════════════════════════════════════════════════

create table if not exists public.gdt_borradores (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  equipo      jsonb not null,                -- { formacion, titulares[], suplentes[], capitan }
  actualizado timestamptz not null default now(),
  check (octet_length(equipo::text) < 4000)
);

alter table public.gdt_borradores enable row level security;

-- Cada uno ve, crea, cambia y borra solo el suyo
drop policy if exists "mi borrador" on public.gdt_borradores;
create policy "mi borrador" on public.gdt_borradores for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.gdt_borradores to authenticated;
