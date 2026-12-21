-- =============================================================================
-- 133 · Utensilios más rápidos: las reglas de lectura (RLS) se calculan UNA vez por consulta, no por fila
--  · Antes, por cada fila se preguntaba «¿es Logística?» y «¿cuál es su área?» (2 consultas por fila):
--    con 181 utensilios eran cientos de consultas internas en cada pantalla. Ahora van entre (select …),
--    que Postgres calcula una sola vez. Mismo resultado: el jefe ve solo su área; Logística, todas.
--  · Índices para las búsquedas por utensilio, conteo y persona.
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar.
-- =============================================================================
do $$
declare r record;
begin
  for r in select * from (values
      ('utensilio_area',  '(select public.fn_ut_es_logistica()) or id = (select public.fn_ut_mi_area())'),
      ('utensilio',       '(select public.fn_ut_es_logistica()) or area_id = (select public.fn_ut_mi_area())'),
      ('utensilio_colaborador', '(select public.fn_ut_es_logistica()) or (select public.fn_ut_mi_area()) is not null'),
      ('utensilio_conteo', '(select public.fn_ut_es_logistica()) or area_id = (select public.fn_ut_mi_area())'),
      ('utensilio_conteo_detalle', '(select public.fn_ut_es_logistica()) or exists (select 1 from public.utensilio_conteo c where c.id = conteo_id and c.area_id = (select public.fn_ut_mi_area()))'),
      ('utensilio_rotura', '(select public.fn_ut_es_logistica()) or area_id = (select public.fn_ut_mi_area())'),
      ('utensilio_rotura_colaborador', '(select public.fn_ut_es_logistica()) or exists (select 1 from public.utensilio_rotura x where x.id = rotura_id and x.area_id = (select public.fn_ut_mi_area()))')
    ) t(tabla, regla)
  loop
    execute format('drop policy if exists p_leer on public.%I', r.tabla);
    execute format('create policy p_leer on public.%I for select to authenticated using (%s)', r.tabla, r.regla);
  end loop;
end $$;

create index if not exists ix_utensilio_rotura_utensilio on public.utensilio_rotura (utensilio_id);
create index if not exists ix_utensilio_rotura_conteo on public.utensilio_rotura (conteo_id) where conteo_id is not null;
create index if not exists ix_utensilio_conteo_detalle_utensilio on public.utensilio_conteo_detalle (utensilio_id);
create index if not exists ix_utensilio_rotura_colaborador_persona on public.utensilio_rotura_colaborador (colaborador_id);
create index if not exists ix_utensilio_area_usuario on public.utensilio_area (usuario_id) where activo;

notify pgrst, 'reload schema';

select tablename as tabla, left(qual, 60) as regla from pg_policies where schemaname = 'public' and tablename like 'utensilio%' order by 1;
