-- =============================================================================
-- 127 · Hotel Umaru: se borra el requerimiento de PRUEBA 001-2026-LOG-UMR y la numeración vuelve a empezar
--  · Se borra con sus bienes (y su cotización, si tuviera). El siguiente requerimiento de área de Umaru será el 001.
--  · Seguro (todo o nada): si tiene alguna compra o ya hay otro requerimiento de área de Umaru en 2026, se detiene.
-- Ejecutar una vez en Supabase → SQL Editor.
-- =============================================================================
do $$
declare
  v_req uuid; v_cons uuid; n int;
begin
  select id, consolidado_id into v_req, v_cons from requerimiento where numero = '001-2026-LOG-UMR';
  if v_req is null then raise exception 'No existe el requerimiento 001-2026-LOG-UMR (quizá ya se borró): no se cambió nada'; end if;
  if exists (select 1 from requerimiento where numero like '%-2026-LOG-UMR' and id <> v_req) then
    raise exception 'Umaru ya tiene otro requerimiento de área en 2026 (%): no se cambió nada',
      (select string_agg(numero, ', ' order by numero) from requerimiento where numero like '%-2026-LOG-UMR' and id <> v_req);
  end if;
  if exists (select 1 from compra where requerimiento_id = v_req
                or cotizacion_id in (select id from cotizacion where requerimiento_id = v_req)) then
    raise exception 'El requerimiento 001-2026-LOG-UMR ya tiene una compra: no se cambió nada';
  end if;

  delete from cotizacion where requerimiento_id = v_req;
  get diagnostics n = row_count;
  raise notice 'Cotizaciones borradas: %', n;
  delete from requerimiento where id = v_req;   -- sus bienes se borran con él
  -- si estaba en una lista del día que quedó vacía, también se quita
  if v_cons is not null and not exists (select 1 from requerimiento where consolidado_id = v_cons)
     and not exists (select 1 from cotizacion where consolidado_id = v_cons) then
    delete from requerimiento_consolidado where id = v_cons;
  end if;

  update correlativo set ultimo = 0 where serie = 'REQ-2026-UMR';
end $$;

-- Verificación: no debe quedar ningún requerimiento de área de Umaru en 2026, y el siguiente será el 001
select (select count(*) from requerimiento where numero like '%-2026-LOG-UMR') as requerimientos_umaru_2026,
       lpad((coalesce((select ultimo from correlativo where serie = 'REQ-2026-UMR'), 0) + 1)::text, 3, '0') || '-2026-LOG-UMR' as siguiente_numero;
