-- =============================================================================
-- 113 · Hotel Umaru, almacén 01: precios reales de 3 entradas por compra (09/12/2026)
--
-- El producto llegó sin boleta y el almacén puso S/ 4.00 por KG. La boleta trae el importe real de lo que llegó:
--   AJÍ PANCA X KG     0.300 KG → S/ 12.00  → S/ 40.00 por KG
--   COMINO GM          0.500 KG → S/ 13.00  → S/ 26.00 por KG
--   PIMIENTO NEGRO KG  0.500 KG → S/ 19.00  → S/ 38.00 por KG
-- (la cantidad registrada no cambia: el importe de cada entrada queda igual al de la boleta)
-- Se corrige en todo lo que guarda ese precio:
--   · la línea de la entrada (Kardex), su lote, la orden de compra, el historial de precios
--     y el costo de referencia del producto (si sigue con el precio mínimo);
--   · el costo promedio del stock y, si hubo salidas después de la entrada, el costo de esas salidas
--     (salieron al costo promedio de ese momento, que cambia con el precio corregido).
-- Las cantidades no cambian. Seguro (todo o nada): se detiene si no encuentra exactamente cada entrada
-- vigente del Hotel Umaru con ese producto y esa cantidad, o si después hubo un traspaso a otro almacén.
-- =============================================================================

do $$
declare
  x record; d record; s record;
  v_n int; v_qty numeric; v_desp numeric; v_shift numeric; v_base numeric; v_signo smallint;
begin
  for x in select * from (values
      ('E-00280', '%AJI PANCA%', 0.3::numeric, 40.00::numeric),
      ('E-00281', '%COMINO%',    0.5::numeric, 26.00::numeric),
      ('E-00282', '%PIMIENT%',   0.5::numeric, 38.00::numeric)
    ) as t(nro, patron, cantidad, precio)
  loop
    -- la línea de la entrada (exactamente una)
    select count(*) into v_n
    from movimiento m
    join almacen a on a.id = m.almacen_id join local l on l.id = a.local_id and l.codigo = 'UM'
    join movimiento_detalle md on md.movimiento_id = m.id
    join producto p on p.id = md.producto_id and public.fn_normalizar(p.nombre) like lower(x.patron)
    where m.nro = x.nro and m.tipo = 'entrada_compra' and not m.anulado and md.cantidad = x.cantidad;
    if v_n <> 1 then
      raise exception 'Entrada % con % de %: se esperaba 1 línea y se encontraron %. No se cambió nada', x.nro, x.cantidad, x.patron, v_n;
    end if;

    select md.id, md.producto_id, md.cantidad, md.costo_unitario as viejo, m.id as mov, m.almacen_id, m.created_at, m.numero,
           m.referencia_tipo, m.referencia_id, p.nombre
      into d
    from movimiento m
    join almacen a on a.id = m.almacen_id join local l on l.id = a.local_id and l.codigo = 'UM'
    join movimiento_detalle md on md.movimiento_id = m.id
    join producto p on p.id = md.producto_id and public.fn_normalizar(p.nombre) like lower(x.patron)
    where m.nro = x.nro and m.tipo = 'entrada_compra' and not m.anulado and md.cantidad = x.cantidad;

    if d.viejo = x.precio then
      raise notice '% (%) ya tiene S/ %: no se toca', x.nro, d.nombre, x.precio;
      continue;
    end if;

    -- después de la entrada no debe haber traspasos de este producto (llevarían el costo a otro almacén)
    if exists (select 1 from movimiento m2 join movimiento_detalle d2 on d2.movimiento_id = m2.id
                where m2.almacen_id = d.almacen_id and d2.producto_id = d.producto_id and not m2.anulado
                  and m2.tipo = 'traslado_salida' and (m2.created_at, m2.numero) > (d.created_at, d.numero)) then
      raise exception '% (%) se traspasó a otro almacén después de la entrada: avisar para corregirlo a mano. No se cambió nada', x.nro, d.nombre;
    end if;

    -- cuánto había antes de la entrada: el stock de hoy menos todo lo que se movió desde la entrada (incluida)
    select st.cantidad - coalesce((
             select sum(t.signo * d2.cantidad) from movimiento m2
             join movimiento_detalle d2 on d2.movimiento_id = m2.id
             join tipo_movimiento t on t.codigo = m2.tipo
             where m2.almacen_id = d.almacen_id and d2.producto_id = d.producto_id and not m2.anulado
               and (m2.created_at, m2.numero) >= (d.created_at, d.numero)), 0)
      into v_qty
    from stock st where st.producto_id = d.producto_id and st.almacen_id = d.almacen_id;
    if v_qty is null then raise exception 'No se encontró el stock de %. No se cambió nada', d.nombre; end if;

    -- 1) la entrada: su línea del Kardex y su lote
    execute 'alter table public.movimiento_detalle disable trigger trg_movdet_inmutable';
    update movimiento_detalle
       set costo_unitario = x.precio,
           observacion = concat_ws(' · ', nullif(observacion, ''), format('Precio corregido de S/ %s a S/ %s con la boleta', round(d.viejo, 2), round(x.precio, 2)))
     where id = d.id;

    -- el costo promedio cambia desde la entrada: v_shift = cuánto sube (o baja) el promedio por unidad
    v_base := greatest(v_qty, 0);
    v_shift := case when v_base + d.cantidad > 0 then (d.cantidad * (x.precio - d.viejo)) / (v_base + d.cantidad) else 0 end;
    v_qty := v_qty + d.cantidad;

    -- 2) lo que vino después, en el orden en que se registró
    for s in
      select d2.id, d2.cantidad, m2.tipo, t.signo
      from movimiento m2
      join movimiento_detalle d2 on d2.movimiento_id = m2.id
      join tipo_movimiento t on t.codigo = m2.tipo
      where m2.almacen_id = d.almacen_id and d2.producto_id = d.producto_id and not m2.anulado
        and (m2.created_at, m2.numero) > (d.created_at, d.numero)
      order by m2.created_at, m2.numero
    loop
      v_signo := s.signo;
      if v_signo < 0 then
        -- salida: salió al costo promedio de ese momento
        update movimiento_detalle set costo_unitario = round(costo_unitario + v_shift, 4) where id = s.id;
        v_qty := v_qty - s.cantidad;
      elsif s.tipo in ('entrada_compra', 'traslado_entrada', 'stock_inicial') then
        -- entrada con su propio precio: diluye la diferencia
        v_base := greatest(v_qty, 0);
        v_shift := case when v_base + s.cantidad > 0 then v_shift * v_base / (v_base + s.cantidad) else v_shift end;
        v_qty := v_qty + s.cantidad;
      else
        -- devolución / ajuste: entró al costo promedio de ese momento
        update movimiento_detalle set costo_unitario = round(costo_unitario + v_shift, 4) where id = s.id;
        v_qty := v_qty + s.cantidad;
      end if;
    end loop;
    execute 'alter table public.movimiento_detalle enable trigger trg_movdet_inmutable';

    update stock set costo_promedio = greatest(round(costo_promedio + v_shift, 4), 0)
     where producto_id = d.producto_id and almacen_id = d.almacen_id;
    update lote set costo_unitario = x.precio where movimiento_id = d.mov and producto_id = d.producto_id;

    -- 3) la orden de compra, el historial de precios y el costo de referencia
    if d.referencia_tipo = 'compra' then
      update compra_detalle set precio_unitario = x.precio
       where compra_id = d.referencia_id and producto_id = d.producto_id and precio_unitario = d.viejo;
      update precio_historial set precio = x.precio
       where compra_detalle_id in (select id from compra_detalle where compra_id = d.referencia_id and producto_id = d.producto_id)
         and precio = d.viejo;
      update compra c set total_documento = (select round(sum(cd.cantidad_recibida * cd.precio_unitario), 2) from compra_detalle cd where cd.compra_id = c.id)
       where c.id = d.referencia_id and c.total_documento is not null
         and c.total_documento = (select round(sum(cd.cantidad_recibida * cd.precio_unitario), 2) from compra_detalle cd where cd.compra_id = c.id)
                                 + round(d.cantidad * (d.viejo - x.precio), 2);
    end if;
    update producto set costo_referencia = x.precio, updated_at = now()
     where id = d.producto_id and costo_referencia = d.viejo;

    raise notice '% · %: S/ % → S/ % (promedio del stock % S/ %)', x.nro, d.nombre, round(d.viejo, 2), round(x.precio, 2),
      case when v_shift >= 0 then '+' else '-' end, abs(round(v_shift, 4));
  end loop;
end $$;

-- Verificación 1: las 3 entradas con su precio corregido (importe: 12.00, 13.00 y 19.00, como la boleta)
select m.nro, p.nombre, md.cantidad, md.costo_unitario as precio, round(md.cantidad * md.costo_unitario, 2) as importe,
       s.cantidad as stock_hoy, s.costo_promedio
from movimiento m
join almacen a on a.id = m.almacen_id join local l on l.id = a.local_id and l.codigo = 'UM'
join movimiento_detalle md on md.movimiento_id = m.id
join producto p on p.id = md.producto_id
left join stock s on s.producto_id = md.producto_id and s.almacen_id = m.almacen_id
where m.nro in ('E-00280', 'E-00281', 'E-00282') and m.tipo = 'entrada_compra' and not m.anulado
order by m.nro;

-- Verificación 2: el disparador que protege el Kardex quedó activo (debe decir O)
select tgname, tgenabled from pg_trigger where tgname = 'trg_movdet_inmutable';
