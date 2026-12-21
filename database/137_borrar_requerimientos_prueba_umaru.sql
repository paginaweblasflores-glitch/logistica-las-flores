-- =============================================================================
-- 137 · Hotel Umaru: se borran los requerimientos de PRUEBA de área de 2026 (001-2026-LOG-UMR y los que haya
--       después, del video tutorial) y la numeración vuelve a empezar: el siguiente será el 001.
--  · Se borran con sus bienes (y su cotización, si tuvieran).
--  · Seguro (todo o nada): si alguno ya tiene una compra, se detiene sin cambiar nada.
-- Ejecutar una vez en Supabase → SQL Editor.
-- =============================================================================
-- Antes de borrar, lo que se va a borrar (revise que sean solo pruebas):
select numero, created_at::date as fecha, estado from requerimiento where numero like '%-2026-LOG-UMR' order by numero;

do $$
declare
  v_ids uuid[]; v_cons uuid[]; n int;
begin
  select array_agg(id), array_agg(distinct consolidado_id) filter (where consolidado_id is not null)
    into v_ids, v_cons from requerimiento where numero like '%-2026-LOG-UMR';
  if v_ids is null then raise exception 'No hay requerimientos de área de Umaru en 2026 (quizá ya se borraron): no se cambió nada'; end if;
  if exists (select 1 from compra where requerimiento_id = any (v_ids)
                or cotizacion_id in (select id from cotizacion where requerimiento_id = any (v_ids))) then
    raise exception 'Alguno ya tiene una compra (%): no se cambió nada',
      (select string_agg(distinct r.numero, ', ') from requerimiento r join compra c on c.requerimiento_id = r.id where r.id = any (v_ids));
  end if;

  delete from cotizacion where requerimiento_id = any (v_ids);
  get diagnostics n = row_count;
  raise notice 'Cotizaciones borradas: %', n;
  delete from requerimiento where id = any (v_ids);   -- sus bienes se borran con ellos
  get diagnostics n = row_count;
  raise notice 'Requerimientos borrados: %', n;
  -- las listas del día que quedaron vacías también se quitan
  delete from requerimiento_consolidado rc where rc.id = any (coalesce(v_cons, '{}'))
     and not exists (select 1 from requerimiento where consolidado_id = rc.id)
     and not exists (select 1 from cotizacion where consolidado_id = rc.id);

  update correlativo set ultimo = 0 where serie = 'REQ-2026-UMR';
end $$;

-- Verificación: no debe quedar ninguno, y el siguiente será el 001
select (select count(*) from requerimiento where numero like '%-2026-LOG-UMR') as requerimientos_umaru_2026,
       lpad((coalesce((select ultimo from correlativo where serie = 'REQ-2026-UMR'), 0) + 1)::text, 3, '0') || '-2026-LOG-UMR' as siguiente_numero;
