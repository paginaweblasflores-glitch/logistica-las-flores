-- =============================================================================
-- 99 · Las Flores: productos registrados en dos almacenes (stock inicial duplicado el 23/11)
--
-- · GALLETA VAINILLA: queda en el Almacén 01 (18 UND). En el Almacén 02 — Cocina solo está su stock inicial
--   repetido (E-00071): se anula (queda en el Kardex como corrección) y se quita de ese almacén.
-- · MAYONESA MACBEL: queda en el Almacén 02 — Cocina (4 KG; el almacén la ajusta a 1 KG). Se ELIMINA del
--   Almacén 01 con todos sus movimientos: su stock inicial E-00169 y su línea en la salida S-00025.
--   La S-00025 NO se anula: sigue con sus demás productos (la galleta sigue en 18).
-- Seguro: si algo no está como se revisó (otros movimientos, otros productos en el stock inicial…), se detiene
-- y no cambia nada (todo o nada).
-- =============================================================================

do $$
declare v_a1 uuid; v_a2 uuid; v_gal uuid; v_may uuid; v_mov record; n int;
begin
  select a.id into v_a1 from almacen a join local l on l.id = a.local_id where l.codigo = 'LF' and a.tipo = 'almacen' and a.nombre ilike 'Almacén 01%';
  select a.id into v_a2 from almacen a join local l on l.id = a.local_id where l.codigo = 'LF' and a.tipo = 'almacen' and a.nombre ilike 'Almacén 02%';
  if v_a1 is null or v_a2 is null then raise exception 'No se encontraron los almacenes 01 y 02 de Las Flores'; end if;
  -- el producto de Las Flores (Umaru tiene su propio catálogo): el que está en los almacenes 01 y 02
  select count(*), min(p.id::text)::uuid into n, v_gal from producto p where p.activo and p.nombre ilike '%galleta%vainilla%'
     and exists (select 1 from producto_almacen x where x.producto_id = p.id and x.almacen_id = v_a1)
     and exists (select 1 from producto_almacen x where x.producto_id = p.id and x.almacen_id = v_a2);
  if n <> 1 then raise exception 'Se esperaba 1 GALLETA VAINILLA en los almacenes 01 y 02 de Las Flores y hay %', n; end if;
  select count(*), min(p.id::text)::uuid into n, v_may from producto p where p.activo and p.nombre ilike '%mayonesa%macbel%'
     and exists (select 1 from producto_almacen x where x.producto_id = p.id and x.almacen_id = v_a1)
     and exists (select 1 from producto_almacen x where x.producto_id = p.id and x.almacen_id = v_a2);
  if n <> 1 then raise exception 'Se esperaba 1 MAYONESA MACBEL en los almacenes 01 y 02 de Las Flores y hay %', n; end if;

  -- 1) GALLETA VAINILLA en el Almacén 02: solo su stock inicial repetido → se anula y se quita del almacén
  if exists (select 1 from movimiento_detalle d join movimiento m on m.id = d.movimiento_id
              where d.producto_id = v_gal and m.almacen_id = v_a2 and not m.anulado and m.tipo <> 'stock_inicial') then
    raise exception 'La galleta tiene otros movimientos en el Almacén 02: no se cambió nada';
  end if;
  for v_mov in select distinct m.id, m.nro from movimiento m join movimiento_detalle d on d.movimiento_id = m.id
                where d.producto_id = v_gal and m.almacen_id = v_a2 and m.tipo = 'stock_inicial' and not m.anulado loop
    if (select count(*) from movimiento_detalle where movimiento_id = v_mov.id) > 1 then
      raise exception 'El stock inicial % trae otros productos: no se cambió nada', v_mov.nro;
    end if;
    update movimiento set anulado = true, motivo_anulacion = 'Corrección del stock inicial (registrado dos veces)' where id = v_mov.id;
    delete from lote where movimiento_id = v_mov.id and producto_id = v_gal and cantidad_disponible = 0;
  end loop;
  delete from stock where producto_id = v_gal and almacen_id = v_a2 and cantidad = 0;
  if exists (select 1 from stock where producto_id = v_gal and almacen_id = v_a2) then
    raise exception 'El stock de la galleta en el Almacén 02 no quedó en 0: no se cambió nada';
  end if;
  delete from producto_almacen where producto_id = v_gal and almacen_id = v_a2;

  -- 2) MAYONESA MACBEL en el Almacén 01: se elimina con todos sus movimientos (stock inicial y su línea de salida)
  if exists (select 1 from movimiento_detalle d join movimiento m on m.id = d.movimiento_id
              where d.producto_id = v_may and m.almacen_id = v_a1 and not m.anulado and m.tipo not in ('stock_inicial', 'salida_consumo')) then
    raise exception 'La mayonesa tiene otros movimientos en el Almacén 01 (no solo stock inicial y salida): no se cambió nada';
  end if;
  execute 'alter table public.movimiento_detalle disable trigger trg_movdet_inmutable';
  -- lo que la salida tomó de sus lotes, sus lotes, sus líneas
  delete from lote_consumo where detalle_id in (select d.id from movimiento_detalle d join movimiento m on m.id = d.movimiento_id
                                                 where d.producto_id = v_may and m.almacen_id = v_a1);
  delete from lote where producto_id = v_may and almacen_id = v_a1;
  for v_mov in select distinct m.id, m.nro, m.tipo from movimiento m join movimiento_detalle d on d.movimiento_id = m.id
                where d.producto_id = v_may and m.almacen_id = v_a1 loop
    delete from movimiento_detalle where movimiento_id = v_mov.id and producto_id = v_may;
    -- el stock inicial era solo de la mayonesa: queda vacío y se borra; la salida sigue con sus otros productos
    delete from movimiento where id = v_mov.id and not exists (select 1 from movimiento_detalle where movimiento_id = v_mov.id);
    raise notice 'Mayonesa quitada de % (%)', v_mov.nro, v_mov.tipo;
  end loop;
  execute 'alter table public.movimiento_detalle enable trigger trg_movdet_inmutable';
  delete from stock where producto_id = v_may and almacen_id = v_a1;
  delete from producto_almacen where producto_id = v_may and almacen_id = v_a1;
end $$;

-- Verificación: galleta solo en el Almacén 01 (18 UND) y mayonesa solo en el Almacén 02 (4 KG, por ajustar a 1)
select p.nombre as producto, a.nombre as almacen, coalesce(s.cantidad, 0) as stock, u.codigo as unidad
from producto p
join producto_almacen pa on pa.producto_id = p.id
join almacen a on a.id = pa.almacen_id
join local l on l.id = a.local_id and l.codigo = 'LF'
join unidad_medida u on u.id = p.unidad_id
left join stock s on s.producto_id = p.id and s.almacen_id = a.id
where p.activo and (p.nombre ilike '%galleta%vainilla%' or p.nombre ilike '%mayonesa%macbel%')
order by p.nombre, a.nombre;

-- y el disparador que protege el Kardex quedó activo (debe decir O)
select tgname, tgenabled from pg_trigger where tgname = 'trg_movdet_inmutable';
