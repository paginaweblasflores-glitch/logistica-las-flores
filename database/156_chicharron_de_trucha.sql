-- 156 · Carne nueva en el Kardex: CHICHARRÓN DE TRUCHA, entre Trucha y Ceviche, con su fila en la hojita (1 plato = 1 porción).
insert into public.prod_producto (nombre, tipo, unidad, porcion) values ('CHICHARRÓN DE TRUCHA', 'kardex', 'KG', 'platos') on conflict (local_id, upper(nombre)) do nothing;
insert into public.prod_plato (nombre) values ('CHICHARRÓN DE TRUCHA') on conflict (local_id, upper(nombre)) do nothing;
insert into public.prod_plato_carne (plato_id, producto_id, factor, concepto)
select pl.id, p.id, 1, 'venta' from public.prod_plato pl join public.prod_producto p on p.local_id = pl.local_id and p.nombre = pl.nombre and p.tipo = 'kardex'
where pl.nombre = 'CHICHARRÓN DE TRUCHA' on conflict (plato_id, producto_id) do nothing;

-- el orden de las pestañas y el de la hojita
update public.prod_producto p set orden = x.n
from unnest(array['CUY', 'CHICHARRÓN', 'LECHÓN', 'CHULETA', 'TRUCHA', 'CHICHARRÓN DE TRUCHA', 'CEVICHE', 'FILETE', 'POLLO', 'MILANESA', 'LOMO']) with ordinality x(nombre, n)
where p.nombre = x.nombre and p.tipo = 'kardex';
update public.prod_plato p set orden = x.n
from unnest(array['CUY ENTERO', 'CUY MEDIO', 'MIXTO', 'CHICHARRÓN', 'PUCA', 'LECHÓN', 'CHULETA DE CERDO', 'TRUCHA', 'CHICHARRÓN DE TRUCHA', 'CEVICHE', 'FILETE', 'POLLO', 'MILANESA', 'LOMO']) with ordinality x(nombre, n)
where p.nombre = x.nombre;

-- Verificación: 11 carnes, 14 platos, y la nueva entre Trucha y Ceviche
select (select count(*) from public.prod_producto where tipo = 'kardex' and activo) as carnes, (select count(*) from public.prod_plato where activo) as platos,
       (select string_agg(nombre, ' · ' order by orden) from public.prod_producto where tipo = 'kardex' and activo) as pestanas;
