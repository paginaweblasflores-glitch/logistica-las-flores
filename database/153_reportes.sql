-- =============================================================================
--  153_reportes.sql
--  El módulo Reportes de Logística y de cada almacén. Solo lee: no cambia ningún dato.
--   · fn_reporte: todas las cifras del periodo y del periodo anterior, calculadas en la base (sin el tope de 1000 filas).
--   · fn_reporte_detalle: la lista de lo comprado o de lo que salió, por páginas.
--  Qué cuenta:
--   · Comprado: solo lo RECIBIDO, por fecha de llegada (igual que el Informe al Directorio).
--   · Consumido: salidas a las áreas. Perdido: mermas y faltantes. Los traspasos no son compra ni consumo.
--   · Un dato que falta sale como «Sin …»: cada desglose suma el total.
--  Permisos: los de cada usuario (security invoker): el almacén solo ve su negocio.
--  Se puede ejecutar más de una vez.
-- =============================================================================

create or replace function public.fn_reporte(p_local uuid, p_almacen uuid, p_desde date, p_hasta date, p_desde_ant date, p_hasta_ant date)
returns jsonb language sql stable security invoker set search_path = public as $$
with
  hoy as (select (now() at time zone 'America/Lima')::date as d),
  alm as (
    select a.id, a.nombre, a.tipo, a.local_id, l.nombre as negocio, l.orden
    from almacen a join local l on l.id = a.local_id
    where (p_local is null or a.local_id = p_local) and (p_almacen is null or a.id = p_almacen)
  ),
  -- todo lo recibido hasta el fin del periodo (lo anterior sirve para saber el precio de antes)
  hist as materialized (
    select i.id, i.compra_id, i.almacen_id, i.local_id, i.producto_id, i.producto, i.unidad, i.proveedor_id,
           coalesce(i.proveedor, 'Sin proveedor') as proveedor, i.cantidad, i.precio_unitario as precio, i.total, i.fecha_ingreso,
           (i.fecha_ingreso at time zone 'America/Lima')::date as dia,
           coalesce(cp.nombre, ca.nombre, 'Sin categoría') as categoria
    from v_ingreso_almacen i
    join alm on alm.id = i.almacen_id
    left join producto p on p.id = i.producto_id
    left join categoria ca on ca.id = p.categoria_id
    left join categoria cp on cp.id = ca.padre_id
    where (i.fecha_ingreso at time zone 'America/Lima')::date <= p_hasta
  ),
  com as (select * from hist where dia >= p_desde),
  com_ant as (select * from hist where dia between p_desde_ant and p_hasta_ant),
  mov_todo as materialized (
    select m.id, m.tipo, t.nombre as tipo_nombre, t.signo, m.almacen_id, (m.fecha at time zone 'America/Lima')::date as dia,
           coalesce(ar.nombre, 'Sin área') as area, d.producto_id, p.nombre as producto, u.codigo as unidad,
           coalesce(cp.nombre, ca.nombre, 'Sin categoría') as categoria, d.cantidad, coalesce(d.costo_unitario, 0) as costo,
           round(d.cantidad * coalesce(d.costo_unitario, 0), 2) as valor,
           coalesce(nullif(btrim(m.observacion), ''), mo.nombre, 'Sin motivo') as motivo
    from movimiento m
    join alm on alm.id = m.almacen_id
    join movimiento_detalle d on d.movimiento_id = m.id
    join tipo_movimiento t on t.codigo = m.tipo
    join producto p on p.id = d.producto_id
    join unidad_medida u on u.id = p.unidad_id
    left join categoria ca on ca.id = p.categoria_id
    left join categoria cp on cp.id = ca.padre_id
    left join area ar on ar.id = m.area_id
    left join motivo mo on mo.id = m.motivo_id
    where not m.anulado
      and m.fecha >= least(p_desde_ant, p_desde, (select d - 30 from hoy))::timestamp at time zone 'America/Lima'
  ),
  mov as (select * from mov_todo where dia between p_desde and p_hasta),
  mov_ant as (select * from mov_todo where dia between p_desde_ant and p_hasta_ant),
  st as materialized (
    select s.producto_id, s.almacen_id, s.almacen_nombre, s.nombre as producto, s.unidad, s.cantidad, greatest(s.valor, 0) as valor, s.costo_promedio
    from v_stock s join alm on alm.id = s.almacen_id where s.cantidad > 0
  ),
  -- precio: lo que se pagaba antes del periodo (o en su primera compra) contra cada compra del periodo
  precios as (
    select c.producto_id, c.local_id, max(c.producto) as producto, max(c.unidad) as unidad,
           coalesce(
             (select h.precio from hist h where h.producto_id = c.producto_id and h.local_id = c.local_id and h.precio > 0 and h.dia < p_desde
               order by h.fecha_ingreso desc, h.id limit 1),
             (array_agg(c.precio order by c.fecha_ingreso, c.id))[1]) as antes,
           (array_agg(c.precio order by c.fecha_ingreso desc, c.id desc))[1] as ahora,
           sum(c.cantidad) as cantidad, sum(c.total) as total
    from com c where c.producto_id is not null and c.precio > 0 group by c.producto_id, c.local_id
  ),
  -- los últimos 30 días (o desde que hay salidas): cuánto sale por día y qué no se mueve
  inicio as (
    select min((m.fecha at time zone 'America/Lima')::date) as d
    from movimiento m join alm on alm.id = m.almacen_id where m.tipo = 'salida_consumo' and not m.anulado
  ),
  ritmo as (
    select producto_id, almacen_id, sum(cantidad) / greatest(1, least(30, (select d from hoy) - (select d from inicio) + 1)) as por_dia
    from mov_todo where tipo = 'salida_consumo' and dia > (select d - 30 from hoy) group by 1, 2
  ),
  ultima as (
    select d.producto_id, m.almacen_id, max((m.fecha at time zone 'America/Lima')::date) filter (where t.signo < 0) as salida,
           min((m.fecha at time zone 'America/Lima')::date) as primero
    from movimiento m join alm on alm.id = m.almacen_id join movimiento_detalle d on d.movimiento_id = m.id join tipo_movimiento t on t.codigo = m.tipo
    where not m.anulado group by 1, 2
  )
select jsonb_build_object(
  'inicio', (select d from inicio),
  'compras', (select jsonb_build_object('total', coalesce(sum(total), 0), 'compras', count(distinct compra_id), 'lineas', count(*),
                'proveedores', count(distinct proveedor_id), 'productos', count(distinct coalesce(producto_id::text, producto)),
                'sin_precio', count(*) filter (where total = 0 and cantidad > 0)) from com),
  'compras_ant', (select coalesce(sum(total), 0) from com_ant),
  'consumo', (select jsonb_build_object('total', coalesce(sum(valor), 0), 'lineas', count(*), 'sin_costo', count(*) filter (where costo = 0)) from mov where tipo = 'salida_consumo'),
  'consumo_ant', (select coalesce(sum(valor), 0) from mov_ant where tipo = 'salida_consumo'),
  'perdida', (select jsonb_build_object('total', coalesce(sum(valor), 0), 'lineas', count(*), 'sin_costo', count(*) filter (where costo = 0)) from mov where tipo in ('merma', 'ajuste_negativo')),
  'perdida_ant', (select coalesce(sum(valor), 0) from mov_ant where tipo in ('merma', 'ajuste_negativo')),
  'stock', (select jsonb_build_object('valor', coalesce((select sum(v) from (select round(sum(valor), 2) as v from st group by almacen_id) x), 0), 'productos', count(*), 'sin_costo', count(*) filter (where coalesce(costo_promedio, 0) = 0)) from st),
  'por_almacen', (select coalesce(jsonb_agg(to_jsonb(x) - 'orden' order by x.orden, x.almacen), '[]') from (
      select alm.nombre as almacen, alm.negocio, alm.orden,
             coalesce((select sum(total) from com where almacen_id = alm.id), 0) as compras,
             coalesce((select sum(valor) from mov where almacen_id = alm.id and tipo = 'salida_consumo'), 0) as consumo,
             coalesce((select sum(valor) from mov where almacen_id = alm.id and tipo in ('merma', 'ajuste_negativo')), 0) as perdida,
             coalesce((select round(sum(valor), 2) from st where almacen_id = alm.id), 0) as stock, alm.tipo
      from alm) x where x.tipo = 'almacen' or x.compras + x.consumo + x.perdida + x.stock > 0),
  'serie', (select coalesce(jsonb_agg(x order by x.dia), '[]') from (
      select dia, sum(compras) as compras, sum(consumo) as consumo from (
        select dia, total as compras, 0 as consumo from com union all select dia, 0, valor from mov where tipo = 'salida_consumo') y group by dia) x),
  'categorias', (select coalesce(jsonb_agg(x order by x.total desc, x.nombre), '[]') from (
      select categoria as nombre, sum(total) as total from com group by 1) x),
  'proveedores', (select coalesce(jsonb_agg(x order by x.total desc, x.nombre), '[]') from (
      select proveedor as nombre, count(distinct compra_id) as compras, count(distinct coalesce(producto_id::text, producto)) as productos,
             max(dia) as ultima, sum(total) as total from com group by proveedor_id, proveedor) x),
  'productos', (select coalesce(jsonb_agg(x order by x.total desc, x.nombre), '[]') from (
      select max(producto) as nombre, unidad, count(*) as veces, sum(cantidad) as cantidad, sum(total) as total
      from com group by coalesce(producto_id::text, producto), unidad) x),
  'precios', (select coalesce(jsonb_agg(x order by x.efecto desc, x.nombre), '[]') from (
      select p.producto as nombre, l.nombre as negocio, p.unidad, p.antes, p.ahora, round((p.ahora - p.antes) / p.antes, 4) as variacion,
             round(p.total - p.antes * p.cantidad, 2) as efecto
      from precios p join local l on l.id = p.local_id where p.antes > 0 and p.ahora <> p.antes) x),
  'areas', (select coalesce(jsonb_agg(x order by x.total desc, x.nombre), '[]') from (
      select area as nombre, count(distinct id) as salidas, count(distinct producto_id) as productos, count(*) filter (where costo = 0) as sin_costo, sum(valor) as total
      from mov where tipo = 'salida_consumo' group by 1) x),
  'consumidos', (select coalesce(jsonb_agg(x order by x.total desc, x.veces desc, x.nombre, x.area), '[]') from (
      select producto as nombre, area, unidad, count(*) as veces, sum(cantidad) as cantidad, sum(valor) as total
      from mov where tipo = 'salida_consumo' group by producto_id, producto, area, unidad) x),
  'tipos', (select coalesce(jsonb_agg(x order by x.signo desc, x.total desc, x.nombre), '[]') from (
      select tipo_nombre as nombre, signo, count(distinct id) as registros, count(*) as lineas, sum(valor) as total from mov group by 1, 2) x),
  'perdidas', (select coalesce(jsonb_agg(x order by x.total desc, x.dia desc, x.nombre), '[]') from (
      select dia, tipo_nombre as tipo, producto as nombre, motivo, cantidad, unidad, valor as total from mov where tipo in ('merma', 'ajuste_negativo')) x),
  'por_acabarse', (select coalesce(jsonb_agg(x order by x.dias, x.nombre), '[]') from (
      select p.nombre, a.nombre as almacen, u.codigo as unidad, coalesce(st.cantidad, 0) as stock, round(r.por_dia, 2) as por_dia,
             floor(coalesce(st.cantidad, 0) / r.por_dia) as dias
      from ritmo r join producto p on p.id = r.producto_id and p.activo join unidad_medida u on u.id = p.unidad_id join alm a on a.id = r.almacen_id
      left join st on st.producto_id = r.producto_id and st.almacen_id = r.almacen_id
      where r.por_dia > 0 and coalesce(st.cantidad, 0) / r.por_dia < 8) x),
  'sin_movimiento', (select coalesce(jsonb_agg(x order by x.valor desc, x.nombre), '[]') from (
      select st.producto as nombre, st.almacen_nombre as almacen, st.unidad, st.cantidad, round(st.valor, 2) as valor, ul.salida
      from st join ultima ul on ul.producto_id = st.producto_id and ul.almacen_id = st.almacen_id
      where ul.primero <= (select d - 30 from hoy) and coalesce(ul.salida, '2000-01-01') <= (select d - 30 from hoy)) x),
  'por_vencer', (select coalesce(jsonb_agg(x order by x.vence, x.nombre), '[]') from (
      select v.producto as nombre, v.almacen, v.cantidad_disponible as cantidad, v.fecha_vencimiento as vence, v.fecha_vencimiento - (select d from hoy) as dias,
             round(v.cantidad_disponible * v.costo_unitario, 2) as valor
      from v_lote_fifo v join alm on alm.id = v.almacen_id where v.fecha_vencimiento <= (select d + 30 from hoy)) x),
  'requerimientos', (select coalesce(jsonb_agg(x order by x.total desc, x.nombre), '[]') from (
      select coalesce(ar.nombre, case when r.origen = 'almacen' then 'Almacén' end, 'Sin área') as nombre, l.nombre as negocio, count(*) as total,
             count(*) filter (where r.estado in ('atendido', 'cerrado')) as atendidos, count(*) filter (where r.estado = 'rechazado') as rechazados,
             count(*) filter (where r.estado not in ('atendido', 'cerrado', 'rechazado')) as pendientes
      from requerimiento r join local l on l.id = r.local_id left join area ar on ar.id = r.area_id
      where p_almacen is null and (p_local is null or r.local_id = p_local) and (r.created_at at time zone 'America/Lima')::date between p_desde and p_hasta
      group by 1, 2) x),
  'corregir', (select coalesce(jsonb_agg(x order by x.veces desc, x.nombre), '[]') from (
      select 'Compra sin precio' as problema, c.producto as nombre, a.nombre as almacen, count(*) as veces from com c join alm a on a.id = c.almacen_id where c.total = 0 and c.cantidad > 0 group by 2, 3
      union all
      select 'Compra sin proveedor', c.producto, a.nombre, count(*) from com c join alm a on a.id = c.almacen_id where c.proveedor_id is null group by 2, 3
      union all
      select 'Salida sin costo', m.producto, a.nombre, count(*) from mov m join alm a on a.id = m.almacen_id where m.costo = 0 and m.tipo in ('salida_consumo', 'merma', 'ajuste_negativo') group by 2, 3) x)
)
$$;

-- La lista detallada, lo más reciente primero. p_limite null = todo (para el PDF y el Excel).
create or replace function public.fn_reporte_detalle(p_tipo text, p_local uuid, p_almacen uuid, p_desde date, p_hasta date, p_limite int default null, p_salto int default 0)
returns jsonb language sql stable security invoker set search_path = public as $$
with lin as materialized (
    select i.fecha_ingreso as momento, i.id, i.numero, i.almacen, i.producto, i.cantidad, i.unidad, i.precio_unitario as precio, i.total, coalesce(i.proveedor, 'Sin proveedor') as quien
    from v_ingreso_almacen i
    where p_tipo = 'compras' and (p_local is null or i.local_id = p_local) and (p_almacen is null or i.almacen_id = p_almacen)
      and i.fecha_ingreso >= p_desde::timestamp at time zone 'America/Lima' and i.fecha_ingreso < (p_hasta + 1)::timestamp at time zone 'America/Lima'
    union all
    select m.fecha, d.id, coalesce(m.nro, m.numero::text), a.nombre, p.nombre, d.cantidad, u.codigo, coalesce(d.costo_unitario, 0),
           round(d.cantidad * coalesce(d.costo_unitario, 0), 2), coalesce(ar.nombre, 'Sin área')
    from movimiento m join movimiento_detalle d on d.movimiento_id = m.id join almacen a on a.id = m.almacen_id
    join producto p on p.id = d.producto_id join unidad_medida u on u.id = p.unidad_id left join area ar on ar.id = m.area_id
    where p_tipo = 'salidas' and m.tipo = 'salida_consumo' and not m.anulado
      and (p_local is null or m.local_id = p_local) and (p_almacen is null or m.almacen_id = p_almacen)
      and m.fecha >= p_desde::timestamp at time zone 'America/Lima' and m.fecha < (p_hasta + 1)::timestamp at time zone 'America/Lima'
)
select jsonb_build_object('total', (select count(*) from lin), 'filas', (
  select coalesce(jsonb_agg(to_jsonb(x) - 'momento' - 'id' order by x.momento desc, x.id), '[]') from (
    select *, (momento at time zone 'America/Lima')::date as dia from lin order by momento desc, id limit p_limite offset p_salto) x))
$$;

revoke all on function public.fn_reporte(uuid, uuid, date, date, date, date), public.fn_reporte_detalle(text, uuid, uuid, date, date, int, int) from public, anon;
grant execute on function public.fn_reporte(uuid, uuid, date, date, date, date), public.fn_reporte_detalle(text, uuid, uuid, date, date, int, int) to authenticated;
notify pgrst, 'reload schema';

-- Verificación: lo comprado y consumido este mes en cada negocio
select l.nombre as negocio, r.j->'compras'->>'total' as comprado, r.j->'consumo'->>'total' as consumido, r.j->'stock'->>'valor' as stock_hoy
from local l, lateral (select fn_reporte(l.id, null, date_trunc('month', now() at time zone 'America/Lima')::date, (now() at time zone 'America/Lima')::date,
  (date_trunc('month', now() at time zone 'America/Lima') - interval '1 month')::date, ((now() at time zone 'America/Lima') - interval '1 month')::date) as j) r
where l.activo order by l.orden;
