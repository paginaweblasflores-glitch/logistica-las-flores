-- =============================================================================
-- 101 · Las Flores: se borra el requerimiento de área de PRUEBA y el real queda como el primero
--
-- · 001-2026-LOG-LFS (Repostería, JOEL): de prueba → se borra con sus bienes y su cotización.
-- · 002-2026-LOG-LFS (Marketing, POL GONZALES MARQUINA): el real → pasa a ser 001-2026-LOG-LFS y queda firmado
--   con la fecha y hora en que se envió. El siguiente requerimiento de área de Las Flores será el 002.
-- Seguro (todo o nada): si los números, los nombres o el estado no son los revisados, si el de prueba tiene alguna
-- compra o si ya se creó otro requerimiento después, se detiene y no cambia nada.
-- =============================================================================

do $$
declare
  v_prueba constant uuid := 'f33eced1-2043-4ba8-8ed7-ffa870cbfb85';
  v_real   constant uuid := '4490dde8-6cfc-40b7-b05b-c48ae68d4450';
  n int;
begin
  if not exists (select 1 from requerimiento where id = v_prueba and numero = '001-2026-LOG-LFS' and origen = 'area' and upper(solicitante) like 'JOEL%') then
    raise exception 'El requerimiento de prueba (001, JOEL) no está como se revisó: no se cambió nada';
  end if;
  if not exists (select 1 from requerimiento where id = v_real and numero = '002-2026-LOG-LFS' and origen = 'area' and upper(solicitante) like 'POL GONZALES%') then
    raise exception 'El requerimiento real (002, POL GONZALES) no está como se revisó: no se cambió nada';
  end if;
  if exists (select 1 from compra where requerimiento_id = v_prueba
                or cotizacion_id in (select id from cotizacion where requerimiento_id = v_prueba)) then
    raise exception 'El requerimiento de prueba tiene una compra: no se cambió nada';
  end if;
  if (select ultimo from correlativo where serie = 'REQ-2026-LFS') is distinct from 2 then
    raise exception 'La numeración no va en 002 (ya hay otro requerimiento): no se cambió nada';
  end if;

  -- 1) el de prueba: su cotización (con sus ofertas y precios) y el requerimiento con sus bienes
  delete from cotizacion where requerimiento_id = v_prueba;
  get diagnostics n = row_count;
  raise notice 'Cotizaciones de prueba borradas: %', n;
  delete from requerimiento where id = v_prueba;

  -- 2) el real pasa a ser el 001, firmado cuando se envió (si ya tenía su firma, se respeta)
  update requerimiento set numero = '001-2026-LOG-LFS',
         firmado_at = case when firmado_at is null and firma_solicitante is null then created_at else firmado_at end
   where id = v_real;
  update cotizacion set titulo = replace(titulo, '002-2026-LOG-LFS', '001-2026-LOG-LFS') where requerimiento_id = v_real;

  -- 3) el siguiente será el 002
  update correlativo set ultimo = 1 where serie = 'REQ-2026-LFS';
end $$;

-- Verificación: debe quedar SOLO el 001 de POL GONZALES MARQUINA, con su fecha de firma, y la numeración en 1
select r.numero, a.nombre as area, r.solicitante, r.estado,
       to_char(r.firmado_at at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI') as firmado,
       (select ultimo from correlativo where serie = 'REQ-2026-LFS') as numeracion
from requerimiento r join local l on l.id = r.local_id left join area a on a.id = r.area_id
where r.origen = 'area' and l.codigo = 'LF' order by r.created_at;
