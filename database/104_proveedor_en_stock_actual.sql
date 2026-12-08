-- =============================================================================
-- 104 · Excel «Stock actual»: columna PROVEEDOR
-- El último proveedor al que se le compró cada producto en ese negocio (compras aprobadas o recibidas; no borradores ni anuladas).
-- Vacío si el producto nunca se compró en el sistema (solo tiene stock inicial).
-- Ejecutar una vez en Supabase → SQL Editor (proyecto de logística). Es reejecutable.
-- =============================================================================
drop function if exists public.fn_reporte_stock(uuid, uuid);
create function public.fn_reporte_stock(p_local uuid, p_almacen uuid default null)
returns table(almacen text, codigo bigint, producto text, zona text, categoria text, unidad text, stock numeric,
              en_presentacion text, costo_promedio numeric, valor numeric, minimo numeric, estado text, proveedor text)
language sql stable security invoker set search_path = public as $$
  select s.almacen_nombre, s.codigo_almacen, s.nombre,
         case s.zona when 'alimentos' then 'Alimentos y bebidas' when 'contacto' then 'Contacto con alimentos'
                     when 'quimicos' then 'Limpieza y químicos' when 'no_alimentarios' then 'No alimentarios' else 'Sin zona' end,
         s.categoria, s.unidad, s.cantidad,
         fn_en_presentacion(s.cantidad, s.unidad, s.presentacion, s.presentacion_cantidad),
         s.costo_promedio, s.valor, s.stock_minimo,
         case s.estado when 'agotado' then 'Agotado' when 'critico' then 'Por reponer' when 'exceso' then 'Exceso' else 'Normal' end,
         (select pr.razon_social
            from compra_detalle cd
            join compra c on c.id = cd.compra_id and c.estado in ('aprobada', 'recibida') and c.local_id = s.local_id
            join proveedor pr on pr.id = c.proveedor_id
           where cd.producto_id = s.producto_id
           order by c.fecha desc, c.created_at desc
           limit 1)
  from v_stock s
  where s.local_id = p_local and s.almacen_tipo = 'almacen' and (p_almacen is null or s.almacen_id = p_almacen)
  order by s.almacen_nombre,
           case s.zona when 'alimentos' then 1 when 'contacto' then 2 when 'quimicos' then 3 when 'no_alimentarios' then 4 else 5 end,
           s.categoria nulls last, s.nombre
$$;
grant execute on function public.fn_reporte_stock(uuid, uuid) to authenticated;

-- Verificación: cuántos productos de cada negocio ya tienen proveedor
select l.codigo as negocio, count(*) as productos, count(r.proveedor) as con_proveedor
from local l, lateral fn_reporte_stock(l.id) r group by l.codigo order by l.codigo;
