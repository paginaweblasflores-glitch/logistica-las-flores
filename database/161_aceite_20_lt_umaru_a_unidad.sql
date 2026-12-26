-- =============================================================================
-- 161 · Hotel Umaru, Almacén 01: «ACEITE 20 LT» pasa de Litro a Unidad (pedido del almacén, 26/12/2026)
--  · Siempre se contó por baldes (25 «litros» son 25 baldes): NO cambian las cantidades, los precios ni el Kardex,
--    solo el nombre de la unidad. Los movimientos anteriores también se leerán en «unidad».
--  · El requerimiento pendiente RA-UM-2026-0024 también pasa a Unidad, con la misma cantidad (pide baldes).
--  · Las Flores no se toca.
--  · Todo o nada: se detiene sin cambiar nada si el stock ya no es 25, si Las Flores usa esta misma ficha
--    o si hay un traspaso, una compra u otro requerimiento pendiente en litros.
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar.
-- =============================================================================
do $$
declare
  v_ids uuid[]; v_id uuid; v_stock numeric; v_pend text;
  v_l uuid := (select id from unidad_medida where codigo = 'L');
  v_und uuid := (select id from unidad_medida where codigo = 'UND');
begin
  select array_agg(p.id) into v_ids
    from producto p
    join producto_almacen pa on pa.producto_id = p.id
    join almacen a on a.id = pa.almacen_id and a.codigo = 'ALM-UM'
   where p.activo and pa.codigo = 38 and fn_normalizar(p.nombre) = fn_normalizar('ACEITE 20 LT');
  if coalesce(cardinality(v_ids), 0) <> 1 then
    raise exception 'Se esperaba 1 ACEITE 20 LT con código 38 en Umaru y se encontraron %. No se cambió nada', coalesce(cardinality(v_ids), 0);
  end if;
  v_id := v_ids[1];

  if (select unidad_id from producto where id = v_id) = v_und then
    raise notice 'Ya está en Unidad: no hay nada que cambiar';
    return;
  end if;
  if v_l is null or v_und is null or (select unidad_id from producto where id = v_id) <> v_l then
    raise exception 'El producto no está en Litro. No se cambió nada';
  end if;
  if exists (select 1 from producto_local pl join local l on l.id = pl.local_id where pl.producto_id = v_id and l.codigo <> 'UM') then
    raise exception 'Las Flores usa esta misma ficha: también le cambiaría la unidad. No se cambió nada';
  end if;

  -- nadie registra este producto mientras se cambia
  perform 1 from stock where producto_id = v_id for update;
  select coalesce(sum(cantidad), 0) into v_stock from stock where producto_id = v_id;
  if v_stock <> 25 then
    raise exception 'El stock ahora es % y no 25: hubo un movimiento. No se cambió nada', round(v_stock, 2);
  end if;

  select string_agg(distinct doc, ', ') into v_pend from (
    select t.numero as doc from traslado t join traslado_detalle d on d.traslado_id = t.id
     where t.estado = 'enviado' and (d.producto_id = v_id or d.producto_destino_id = v_id)
    union all
    select c.numero from compra c join compra_detalle d on d.compra_id = c.id
     where c.estado in ('borrador', 'aprobada') and d.producto_id = v_id and d.unidad_pedido_id = v_l
    union all
    select r.numero from requerimiento r join requerimiento_detalle d on d.requerimiento_id = r.id
     where r.estado in ('solicitado', 'en_cotizacion', 'aprobado') and d.producto_id = v_id and d.unidad_pedido_id = v_l
       and r.numero <> 'RA-UM-2026-0024'
  ) x;
  if v_pend is not null then
    raise exception 'Hay documentos pendientes con este aceite: %. No se cambió nada', v_pend;
  end if;

  -- el sistema no deja cambiar la unidad de un producto con movimientos: se permite solo para este cambio
  execute 'alter table public.producto disable trigger tg_producto_unidad_fija';
  update producto set unidad_id = v_und, updated_at = now() where id = v_id;
  execute 'alter table public.producto enable trigger tg_producto_unidad_fija';

  -- el pedido pendiente: misma cantidad, en unidad
  update requerimiento_detalle d set unidad_pedido_id = v_und
    from requerimiento r
   where r.id = d.requerimiento_id and r.numero = 'RA-UM-2026-0024' and d.producto_id = v_id and d.unidad_pedido_id = v_l;
end $$;

-- Resultado: cómo quedó en cada negocio (Umaru debe decir UND y 25)
select l.nombre as negocio, a.nombre as almacen, pa.codigo, p.nombre as producto, u.codigo as unidad,
       round(s.cantidad, 2) as stock, round(s.costo_promedio, 2) as precio_por_unidad, round(s.valor, 2) as valor,
       (select string_agg(r.numero || ': ' || round(coalesce(d.cantidad_pedida, d.cantidad_solicitada), 2) || ' ' || coalesce(up.codigo, u.codigo), ', ')
          from requerimiento_detalle d join requerimiento r on r.id = d.requerimiento_id
          left join unidad_medida up on up.id = d.unidad_pedido_id
         where d.producto_id = p.id and r.numero = 'RA-UM-2026-0024') as pedido_pendiente
  from producto p
  join producto_almacen pa on pa.producto_id = p.id
  join almacen a on a.id = pa.almacen_id join local l on l.id = a.local_id
  join unidad_medida u on u.id = p.unidad_id
  left join stock s on s.producto_id = p.id and s.almacen_id = a.id
 where p.activo and fn_normalizar(p.nombre) = fn_normalizar('ACEITE 20 LT')
 order by l.nombre desc;
