-- =============================================================================
-- 103b · KARDEX RESUMIDO DE LOS PRODUCTOS QUE NO CUADRAN CON EL CONTEO (SOLO LECTURA)
--
-- Para comparar con el conteo físico de Hernán y con Tumisoft: por producto y almacén,
-- lo que entró y salió y el stock de hoy (columnas cortas: entra en una pantalla).
--   inicial  = stock inicial
--   compras  = entradas por compra
--   otras_ent = traspasos recibidos + devoluciones + ajustes positivos
--   salidas  = salidas a áreas / venta
--   otras_sal = traspasos enviados + mermas + ajustes negativos + devoluciones a proveedor
--   hoy      = stock de hoy (= inicial + compras + otras_ent − salidas − otras_sal)
--   en_cajas = líneas registradas en otra unidad (cajas, paquetes): revisar su equivalencia
-- Cambie la palabra de búsqueda (línea marcada) para revisar otros productos: '%cerveza%', '%gaseosa%'…
-- =============================================================================
with buscar as (select '%cerveza%'::text as patron)          -- ← palabra a buscar
select lo.codigo as neg, p.nombre as producto,
       fn_num(coalesce(sum(d.cantidad) filter (where m.tipo = 'stock_inicial'), 0))  as inicial,
       fn_num(coalesce(sum(d.cantidad) filter (where m.tipo = 'entrada_compra'), 0)) as compras,
       fn_num(coalesce(sum(d.cantidad) filter (where t.signo > 0 and m.tipo not in ('stock_inicial','entrada_compra')), 0)) as otras_ent,
       fn_num(coalesce(sum(d.cantidad) filter (where m.tipo in ('salida_consumo','salida_venta')), 0)) as salidas,
       fn_num(coalesce(sum(d.cantidad) filter (where t.signo < 0 and m.tipo not in ('salida_consumo','salida_venta')), 0)) as otras_sal,
       fn_num(s.cantidad) as hoy,
       count(d.id) filter (where d.observacion like '%(1 = %') as en_cajas,
       to_char(max(m.fecha) filter (where t.signo < 0) at time zone 'America/Lima', 'DD/MM') as ult_salida
from producto p
join stock s on s.producto_id = p.id
join almacen a on a.id = s.almacen_id
join local lo on lo.id = a.local_id
left join (movimiento_detalle d
           join movimiento m on m.id = d.movimiento_id and not m.anulado
           join tipo_movimiento t on t.codigo = m.tipo)
       on d.producto_id = p.id and m.almacen_id = s.almacen_id
where p.nombre ilike (select patron from buscar)
group by lo.codigo, a.nombre, p.nombre, s.cantidad
order by lo.codigo, a.nombre, p.nombre;
