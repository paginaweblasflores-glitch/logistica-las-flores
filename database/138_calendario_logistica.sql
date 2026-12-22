-- =============================================================================
-- 138 · Calendario de Logística: qué toca hacer cada día, con aviso días antes (por defecto, 1 día)
--  · Carga el «Calendario logístico 2027» de la imagen: 86 actividades (solo si el calendario está vacío).
--    El 1 de septiembre no está pintado en la imagen, pero su leyenda dice «Día 01 – Información mensual»: se incluye.
--  · Lo ve y lo modifica Logística. «avisar_desde» = la fecha menos los días de aviso (lo usa la campanita).
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar (no duplica).
-- =============================================================================
create table if not exists public.calendario_actividad (
  id           uuid primary key default gen_random_uuid(),
  fecha        date not null,
  tipo         text not null default 'otro' check (tipo in ('mensual', 'almacen_lf', 'almacen_um', 'carnes', 'cafetines', 'otro')),
  titulo       text not null check (btrim(titulo) <> ''),
  detalle      text,
  dias_aviso   integer not null default 1 check (dias_aviso between 0 and 60),
  avisar_desde date generated always as (fecha - dias_aviso) stored,
  created_by   uuid default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now()
);
create index if not exists ix_calendario_actividad_fecha on public.calendario_actividad (fecha);

alter table public.calendario_actividad enable row level security;
drop policy if exists p_leer on public.calendario_actividad;
create policy p_leer on public.calendario_actividad for select to authenticated using ((select public.fn_puede('calendario', 'leer')));
drop policy if exists p_agregar on public.calendario_actividad;
create policy p_agregar on public.calendario_actividad for insert to authenticated with check ((select public.fn_puede('calendario', 'escribir')));
drop policy if exists p_modificar on public.calendario_actividad;
create policy p_modificar on public.calendario_actividad for update to authenticated
  using ((select public.fn_puede('calendario', 'escribir'))) with check ((select public.fn_puede('calendario', 'escribir')));
drop policy if exists p_eliminar on public.calendario_actividad;
create policy p_eliminar on public.calendario_actividad for delete to authenticated using ((select public.fn_puede('calendario', 'escribir')));
grant select, insert, update, delete on public.calendario_actividad to authenticated;

insert into public.calendario_actividad (fecha, tipo, titulo, detalle)
select f, v.tipo, v.titulo, v.detalle
from (values
  ('mensual', 'INFORMACIÓN MENSUAL', 'Reporte de menajería y utensilios rotos. Stock actual de utensilios.', '{2027-01-01,2027-02-01,2027-03-01,2027-04-01,2027-05-01,2027-06-01,2027-07-01,2027-08-01,2027-09-01,2027-10-01,2027-11-01,2027-12-01}'::date[]),
  ('almacen_lf', 'CONTEO DE ALMACÉN LAS FLORES', null, '{2027-01-11,2027-01-25,2027-02-08,2027-02-22,2027-03-08,2027-03-22,2027-04-12,2027-04-26,2027-05-10,2027-05-24,2027-06-14,2027-06-28,2027-07-12,2027-07-26,2027-08-09,2027-08-23,2027-09-13,2027-09-27,2027-10-11,2027-10-25,2027-11-08,2027-11-22,2027-12-13,2027-12-27}'::date[]),
  ('almacen_um', 'CONTEO DE ALMACÉN UMARU', null, '{2027-01-12,2027-01-26,2027-02-09,2027-02-23,2027-03-09,2027-03-23,2027-04-13,2027-04-27,2027-05-11,2027-05-25,2027-06-15,2027-06-29,2027-07-13,2027-07-27,2027-08-10,2027-08-24,2027-09-14,2027-09-28,2027-10-12,2027-10-26,2027-11-09,2027-11-23,2027-12-14,2027-12-28}'::date[]),
  ('carnes', 'CONTEO DE CARNES', null, '{2027-03-27,2027-07-31,2027-11-27}'::date[]),
  ('cafetines', 'CONTEO DE CAFETINES Y CAJAS', null, '{2027-01-30,2027-02-14,2027-02-26,2027-03-14,2027-03-31,2027-04-18,2027-05-16,2027-05-30,2027-05-31,2027-06-13,2027-06-20,2027-06-30,2027-07-18,2027-08-15,2027-08-31,2027-09-12,2027-09-26,2027-10-10,2027-10-31,2027-11-14,2027-11-30,2027-12-12,2027-12-31}'::date[])
) v(tipo, titulo, detalle, fechas), unnest(v.fechas) f
where not exists (select 1 from public.calendario_actividad);

notify pgrst, 'reload schema';

-- Resultado: debe salir mensual 12, almacen_lf 24, almacen_um 24, carnes 3, cafetines 23
select tipo, count(*) as actividades, min(fecha) as primera, max(fecha) as ultima from public.calendario_actividad group by tipo order by min(fecha), tipo;
