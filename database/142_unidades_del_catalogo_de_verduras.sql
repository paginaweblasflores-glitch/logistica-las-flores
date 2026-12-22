-- 142 · Corrige unidades del catálogo de verduras (revisado contra las listas de las áreas y el cuaderno).
-- Solo cambia la unidad que sale por defecto; no toca pedidos. Requiere la 140.
do $$ declare v_bar uuid := (select id from public.pd_area where nombre = 'Bar'); begin
  -- el cuaderno los anota por monto («1 sol»): el ají va por kilo y la hierba por atado, como las demás
  update public.pd_producto set unidad = 'KG' where nombre = 'AJÍ CHARAPITA' and unidad = 'Soles';
  update public.pd_producto set unidad = 'Atado' where nombre = 'SACHACULANTRO' and unidad = 'Soles';
  update public.pd_habitual h set unidad = p.unidad from public.pd_producto p
   where p.id = h.producto_id and p.nombre in ('AJÍ CHARAPITA', 'SACHACULANTRO') and h.unidad = 'Soles';
  -- el Bar pide el mango por caja y el pepino por unidad (Azafate: por kilo y por pack)
  update public.pd_habitual h set unidad = 'Caja' from public.pd_producto p where p.id = h.producto_id and h.area_id = v_bar and p.nombre = 'MANGO' and h.unidad = 'KG';
  update public.pd_habitual h set unidad = 'Unidad' from public.pd_producto p where p.id = h.producto_id and h.area_id = v_bar and p.nombre = 'PEPINO' and h.unidad = 'Pack';
end $$;

-- Resultado: 4 productos con su unidad y la que le sale al Bar
select p.nombre as producto, p.unidad as catalogo, h.unidad as bar
  from public.pd_producto p left join public.pd_habitual h on h.producto_id = p.id and h.area_id = (select id from public.pd_area where nombre = 'Bar')
 where p.nombre in ('AJÍ CHARAPITA', 'SACHACULANTRO', 'MANGO', 'PEPINO') order by p.nombre;
