-- 157 · Hojita de venta: nombres más claros. Solo cambia el nombre: lo registrado y lo que descuenta cada plato quedan igual.
update public.prod_plato set nombre = 'CUY MIXTO' where nombre = 'MIXTO';
update public.prod_plato set nombre = 'FILETE DE TRUCHA' where nombre = 'FILETE';

select p.orden, p.nombre as plato, string_agg(round(pc.factor, 2) || ' ' || c.nombre, ' + ' order by c.orden) as descuenta
from public.prod_plato p join public.prod_plato_carne pc on pc.plato_id = p.id join public.prod_producto c on c.id = pc.producto_id
where p.activo group by p.id, p.orden, p.nombre order by p.orden;
