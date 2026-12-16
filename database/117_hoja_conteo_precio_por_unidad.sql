-- =============================================================================
-- 117 · Hoja de conteo: el precio siempre por la unidad mínima (kilo, litro, unidad…)
--
-- El último precio de compra se guarda en la unidad del producto. Si esa unidad es un empaque con contenido
-- (p. ej. «Saco, trae 50 KG» o «Caja, trae 12 UND»), el precio era el del saco o la caja completa: ahora se
-- divide entre lo que trae y sale por kilo (o por unidad). Los productos que ya están en su unidad mínima
-- (la mayoría) no cambian. Agrega la columna `unidad_precio` (la unidad de ese precio).
-- =============================================================================

drop function if exists public.fn_hoja_conteo(uuid);
create function public.fn_hoja_conteo(p_almacen uuid)
returns table(codigo bigint, producto text, unidad text, zona text, categoria text, stock numeric,
              en_presentacion text, ultimo_precio numeric, unidad_precio text)
language sql stable security invoker set search_path = public as $$
  select x.codigo, x.producto, x.unidad, x.zona, x.categoria, x.stock, x.en_presentacion,
         -- empaque con contenido: precio del empaque ÷ lo que trae
         case when x.empaque and x.precio is not null then round(x.precio / x.contenido, 4) else x.precio end,
         case when x.empaque then x.unidad_contenido else x.unidad end
  from (
    select pa.codigo, p.nombre as producto, u.codigo as unidad,
           case c.zona when 'alimentos' then 'Alimentos y bebidas' when 'contacto' then 'Contacto con alimentos'
                       when 'quimicos' then 'Limpieza y químicos' when 'no_alimentarios' then 'No alimentarios' else 'Sin zona' end as zona,
           coalesce(c.nombre, 'Sin categoría') as categoria,
           coalesce(s.cantidad, 0) as stock,
           fn_en_presentacion(coalesce(s.cantidad, 0), u.codigo, pu.nombre, p.presentacion_cantidad) as en_presentacion,
           -- el último precio de compra (en este almacén; si nunca llegó aquí, en cualquiera del negocio)
           coalesce(
             (select d.precio_unitario from compra_detalle d join compra k on k.id = d.compra_id
               where d.producto_id = p.id and k.estado = 'recibida' and k.almacen_id = pa.almacen_id and d.precio_unitario > 0
               order by coalesce(k.fecha_entrega, k.fecha::timestamptz) desc limit 1),
             (select d.precio_unitario from compra_detalle d join compra k on k.id = d.compra_id
               where d.producto_id = p.id and k.estado = 'recibida' and k.local_id = a.local_id and d.precio_unitario > 0
               order by coalesce(k.fecha_entrega, k.fecha::timestamptz) desc limit 1)) as precio,
           (u.tipo = 'empaque' and coalesce(p.contenido, 0) > 0 and uc.id is not null) as empaque,
           p.contenido, uc.codigo as unidad_contenido,
           case c.zona when 'alimentos' then 1 when 'contacto' then 2 when 'quimicos' then 3 when 'no_alimentarios' then 4 else 5 end as orden_zona
    from producto_almacen pa
    join producto p on p.id = pa.producto_id and p.activo
    join almacen a on a.id = pa.almacen_id
    join unidad_medida u on u.id = p.unidad_id
    left join unidad_medida uc on uc.id = p.contenido_unidad_id
    left join unidad_medida pu on pu.id = p.presentacion_id
    left join categoria c on c.id = p.categoria_id
    left join stock s on s.producto_id = pa.producto_id and s.almacen_id = pa.almacen_id
    where pa.almacen_id = p_almacen
  ) x
  order by x.orden_zona, x.categoria = 'Sin categoría', x.categoria, x.producto
$$;
grant execute on function public.fn_hoja_conteo(uuid) to authenticated;

notify pgrst, 'reload schema';

-- Verificación: productos cuyo precio se pasó a la unidad mínima (precio del empaque ÷ lo que trae)
select a.nombre as almacen, h.producto, h.unidad, h.ultimo_precio, h.unidad_precio
from public.almacen a cross join lateral public.fn_hoja_conteo(a.id) h
where a.tipo = 'almacen' and a.activo and h.unidad <> h.unidad_precio
order by a.nombre, h.producto;
