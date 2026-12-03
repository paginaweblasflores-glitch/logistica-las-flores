-- =============================================================================
-- 102 · Las Flores: la salida a un área que descontó 96 SERVILLETAS pasa a 24 (error al escribir la cantidad)
--
-- Solo esa línea: la salida, sus demás productos, su número y su fecha no cambian. Las 72 de más vuelven al stock
-- y al lote del que salieron (como al anular, pero solo por la diferencia). En la línea queda anotada la corrección.
-- Seguro (todo o nada): se detiene si no encuentra exactamente UNA salida vigente de Las Flores con 96 SERVILLETAS
-- y 1 VASO DESECHABLE 9 ONZAS (la de la captura).
-- =============================================================================

do $$
declare v_det uuid; v_mov uuid; v_nro text; v_alm uuid; v_prod uuid; n int; v_resto numeric := 72; c record; v_da numeric;
begin
  select count(*) into n
  from movimiento_detalle d
  join movimiento m on m.id = d.movimiento_id and not m.anulado and m.tipo = 'salida_consumo'
  join almacen a on a.id = m.almacen_id join local l on l.id = a.local_id and l.codigo = 'LF'
  join producto p on p.id = d.producto_id and upper(btrim(p.nombre)) = 'SERVILLETA'
  where d.cantidad = 96
    and exists (select 1 from movimiento_detalle v join producto pv on pv.id = v.producto_id
                 where v.movimiento_id = m.id and upper(pv.nombre) like 'VASO DESECHABLE 9 ONZAS%' and v.cantidad = 1);
  if n <> 1 then raise exception 'Se esperaba 1 salida con 96 SERVILLETAS y se encontraron %: no se cambió nada', n; end if;

  select d.id, m.id, m.nro, m.almacen_id, d.producto_id into v_det, v_mov, v_nro, v_alm, v_prod
  from movimiento_detalle d
  join movimiento m on m.id = d.movimiento_id and not m.anulado and m.tipo = 'salida_consumo'
  join almacen a on a.id = m.almacen_id join local l on l.id = a.local_id and l.codigo = 'LF'
  join producto p on p.id = d.producto_id and upper(btrim(p.nombre)) = 'SERVILLETA'
  where d.cantidad = 96
    and exists (select 1 from movimiento_detalle v join producto pv on pv.id = v.producto_id
                 where v.movimiento_id = m.id and upper(pv.nombre) like 'VASO DESECHABLE 9 ONZAS%' and v.cantidad = 1);

  execute 'alter table public.movimiento_detalle disable trigger trg_movdet_inmutable';
  -- las 72 vuelven a los lotes de donde salieron (primero al último lote que se usó)
  for c in select lc.lote_id, lc.cantidad from lote_consumo lc join lote lo on lo.id = lc.lote_id
            where lc.detalle_id = v_det order by lo.fecha_ingreso desc, lo.id desc loop
    exit when v_resto <= 0;
    v_da := least(v_resto, c.cantidad);
    update lote set cantidad_disponible = cantidad_disponible + v_da where id = c.lote_id;
    update lote_consumo set cantidad = cantidad - v_da where detalle_id = v_det and lote_id = c.lote_id;
    delete from lote_consumo where detalle_id = v_det and lote_id = c.lote_id and cantidad <= 0;
    v_resto := v_resto - v_da;
  end loop;
  -- la línea: 24 y la nota de la corrección
  update movimiento_detalle
     set cantidad = 24,
         observacion = concat_ws(' · ', nullif(observacion, ''), 'Corregido de 96 a 24 UND (error al escribir la cantidad)')
   where id = v_det;
  execute 'alter table public.movimiento_detalle enable trigger trg_movdet_inmutable';
  -- y el stock del almacén
  update stock set cantidad = cantidad + 72 where producto_id = v_prod and almacen_id = v_alm;
  if not found then raise exception 'No se encontró el stock de la servilleta: no se cambió nada'; end if;
  raise notice 'Salida % corregida: SERVILLETA 96 → 24 (vuelven 72 al stock)', v_nro;
end $$;

-- Verificación: la salida con 24 SERVILLETAS y el stock de hoy (debe haber subido en 72)
select m.nro, to_char(m.fecha at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI') as fecha, d.cantidad as servilletas, d.observacion,
       (select s.cantidad from stock s where s.producto_id = d.producto_id and s.almacen_id = m.almacen_id) as stock_hoy
from movimiento_detalle d
join movimiento m on m.id = d.movimiento_id and not m.anulado and m.tipo = 'salida_consumo'
join almacen a on a.id = m.almacen_id join local l on l.id = a.local_id and l.codigo = 'LF'
join producto p on p.id = d.producto_id and upper(btrim(p.nombre)) = 'SERVILLETA'
where d.observacion like '%Corregido de 96 a 24%';

-- el disparador que protege el Kardex quedó activo (debe decir O)
select tgname, tgenabled from pg_trigger where tgname = 'trg_movdet_inmutable';
