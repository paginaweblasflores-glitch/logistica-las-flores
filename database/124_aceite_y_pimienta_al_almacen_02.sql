-- =============================================================================
-- 124 · Las Flores: el aceite de ajonjolí (P-00730) y el pimiento blanco (P-00731) pasan del Almacén 01 al 02
--  · Entraron al 01 por el traspaso TR-2026-0005 de Umaru, pero son del 02 (Cocina).
--  · Pasan con el stock que tengan hoy, con un traspaso interno (queda en el kardex), y salen de la lista del 01.
--  · Es la misma ficha: conserva su código, su historial y la unión con Umaru. No se crea ni se borra ningún producto.
--  · Si en Las Flores ya hubiera otra ficha de aceite de ajonjolí o de pimienta blanca, se detiene y no cambia nada.
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar.
-- =============================================================================
do $$
declare
  v_lf uuid := (select id from local where codigo = 'LF');
  v_01 uuid := (select id from almacen where codigo = 'ALM-LF'); v_02 uuid := (select id from almacen where codigo = 'ALM2-LF');
  v_ids uuid[]; v_otro text; v_u uuid; v_lineas jsonb; r jsonb;
begin
  select array_agg(id) into v_ids from producto
   where (codigo = 'P-00730' and fn_normalizar(nombre) like '%ajonjol%') or (codigo = 'P-00731' and fn_normalizar(nombre) like '%pimient%blanc%');
  if coalesce(cardinality(v_ids), 0) <> 2 then raise exception 'No se encontraron los dos productos (P-00730 y P-00731): no se cambió nada'; end if;

  select string_agg(p.codigo || ' ' || p.nombre, ', ') into v_otro
    from producto p join producto_local pl on pl.producto_id = p.id and pl.local_id = v_lf
   where p.activo and not p.id = any(v_ids)
     and (fn_normalizar(p.nombre) like '%aceite%ajonjol%' or fn_normalizar(p.nombre) like '%pimient%blanc%');
  if v_otro is not null then raise exception 'Las Flores ya tiene otra ficha parecida: %. No se cambió nada', v_otro; end if;

  -- el stock pasa con un traspaso interno, a nombre del almacenero de Las Flores
  select jsonb_agg(jsonb_build_object('producto_id', producto_id, 'cantidad', cantidad)) into v_lineas
    from stock where almacen_id = v_01 and producto_id = any(v_ids) and cantidad > 0;
  if v_lineas is not null then
    select u.id into v_u from usuario u where u.activo and u.rol = 'almacen'
       and (u.todos_locales or exists (select 1 from usuario_local x where x.usuario_id = u.id and x.local_id = v_lf))
     order by u.todos_locales, u.created_at limit 1;
    if v_u is null then raise exception 'Falta el usuario de almacén de Las Flores'; end if;
    perform set_config('request.jwt.claim.sub', v_u::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_u, 'role', 'authenticated')::text, true);
    r := fn_traspaso_enviar(v_01, v_02, v_lineas, 'CORRECCIÓN: SON DEL ALMACÉN 02', null, clock_timestamp(), 'ALMACÉN 02');
    perform fn_traspaso_recibir((r->>'id')::uuid, (select jsonb_agg(jsonb_build_object('detalle_id', id, 'cantidad', cantidad))
              from traslado_detalle where traslado_id = (r->>'id')::uuid), null, clock_timestamp());
  end if;

  -- quedan en la lista del 02 y salen de la del 01 (solo si allí ya están en 0)
  insert into producto_almacen (producto_id, almacen_id, stock_minimo)
  select id, v_02, coalesce((select stock_minimo from producto_almacen where producto_id = id and almacen_id = v_01), 0) from unnest(v_ids) id
  on conflict (producto_id, almacen_id) do nothing;
  insert into stock (producto_id, almacen_id, cantidad, costo_promedio)
  select id, v_02, 0, coalesce((select costo_promedio from stock where producto_id = id and almacen_id = v_01), 0) from unnest(v_ids) id
  on conflict do nothing;
  if exists (select 1 from stock where almacen_id = v_01 and producto_id = any(v_ids) and cantidad <> 0) then
    raise exception 'Queda stock en el Almacén 01: no se cambió nada';
  end if;
  delete from stock where almacen_id = v_01 and producto_id = any(v_ids);
  delete from producto_almacen where almacen_id = v_01 and producto_id = any(v_ids);
end $$;

-- Resultado: todos los movimientos de los dos productos en Las Flores y, al final, dónde están hoy
with p as (select id, codigo || ' ' || nombre as producto from producto where codigo in ('P-00730', 'P-00731')),
lf as (select a.id, replace(a.nombre, ' — Las Flores', '') as almacen from almacen a join local l on l.id = a.local_id and l.codigo = 'LF'),
filas as (
  select p.producto, m.fecha as orden, to_char(m.fecha at time zone 'America/Lima', 'DD/MM HH24:MI') as fecha, lf.almacen,
         tm.nombre || coalesce(' · ' || m.documento, '') as movimiento, (case when tm.signo > 0 then '+' else '-' end) || round(d.cantidad, 2) as cantidad
    from p join movimiento_detalle d on d.producto_id = p.id join movimiento m on m.id = d.movimiento_id and not m.anulado
    join lf on lf.id = m.almacen_id join tipo_movimiento tm on tm.codigo = m.tipo
  union all
  select p.producto, 'infinity', 'HOY', lf.almacen, 'STOCK ACTUAL', round(s.cantidad, 2)::text
    from p join stock s on s.producto_id = p.id join lf on lf.id = s.almacen_id)
select producto, fecha, almacen, movimiento, cantidad from filas order by producto, orden, cantidad;
