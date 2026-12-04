-- =============================================================================
-- 103 · AUDITORÍA DEL STOCK (SOLO LECTURA: no cambia nada)
--
-- Revisa, producto por producto y almacén por almacén, que el stock que muestra el sistema
-- sea exactamente la suma de sus movimientos (stock inicial + entradas + traspasos recibidos
-- + ajustes positivos − salidas − traspasos enviados − mermas − ajustes negativos).
--
-- Resultado: una fila por cada problema encontrado. SIN FILAS = las cuentas del sistema cuadran.
--   A · DESCUADRE           el stock no es la suma de sus movimientos (error del sistema o de una corrección)
--   B · LOTES               el stock no es la suma de sus lotes (afecta el FIFO/vencimientos, no el total)
--   C · NEGATIVO            se sacó más de lo que había registrado (faltó registrar una entrada)
--   D · TRASPASO SIN RECIBIR salió del origen pero aún no entra al destino
-- =============================================================================
with mov as (
  select m.almacen_id, d.producto_id,
         sum(t.signo * d.cantidad) as suma,
         count(*) as lineas
  from movimiento_detalle d
  join movimiento m on m.id = d.movimiento_id and not m.anulado
  join tipo_movimiento t on t.codigo = m.tipo
  group by 1, 2
),
cuadre as (
  select coalesce(s.almacen_id, mv.almacen_id) as almacen_id, coalesce(s.producto_id, mv.producto_id) as producto_id,
         coalesce(s.cantidad, 0) as stock, coalesce(mv.suma, 0) as movimientos
  from stock s
  full join mov mv on mv.almacen_id = s.almacen_id and mv.producto_id = s.producto_id
),
lotes as (
  select l.almacen_id, l.producto_id, sum(l.cantidad_disponible) as en_lotes
  from lote l group by 1, 2
),
problemas as (
  select 'A · DESCUADRE' as chequeo, c.almacen_id, c.producto_id,
         format('Stock %s · suma de movimientos %s · diferencia %s',
                fn_num(c.stock), fn_num(c.movimientos), fn_num(c.stock - c.movimientos)) as detalle
  from cuadre c where abs(c.stock - c.movimientos) > 0.001
  union all
  select 'B · LOTES', s.almacen_id, s.producto_id,
         format('Stock %s · en lotes %s', fn_num(s.cantidad), fn_num(coalesce(l.en_lotes, 0)))
  from stock s join producto p on p.id = s.producto_id and p.controla_lote
  left join lotes l on l.almacen_id = s.almacen_id and l.producto_id = s.producto_id
  where abs(s.cantidad - coalesce(l.en_lotes, 0)) > 0.001
  union all
  select 'C · NEGATIVO', s.almacen_id, s.producto_id, format('Stock %s', fn_num(s.cantidad))
  from stock s where s.cantidad < 0
  union all
  select 'D · TRASPASO SIN RECIBIR', t.almacen_destino_id, td.producto_id,
         format('%s del %s: %s (desde %s)', t.numero, to_char(t.fecha at time zone 'America/Lima', 'DD/MM/YYYY'),
                fn_num(td.cantidad), (select nombre from almacen where id = t.almacen_origen_id))
  from traslado t join traslado_detalle td on td.traslado_id = t.id
  where t.estado = 'enviado'
)
select x.chequeo, lo.codigo as negocio, a.nombre as almacen, p.codigo, p.nombre as producto, u.codigo as unidad, x.detalle
from problemas x
join almacen a on a.id = x.almacen_id
join local lo on lo.id = a.local_id
join producto p on p.id = x.producto_id
left join unidad_medida u on u.id = p.unidad_id
order by x.chequeo, lo.codigo, a.nombre, p.nombre;
