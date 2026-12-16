-- =============================================================================
-- 116 · Dar de baja un producto aunque tenga cantidad
--
-- Antes había que dejar el stock en 0 para darlo de baja. Ahora se da de baja tenga o no cantidad:
--   · deja de aparecer en el catálogo, el stock, los buscadores (salidas, kardex, requerimientos), el conteo,
--     la hoja de conteo, el stock del día, los avisos de mínimo y de vencimiento, y el valor del almacén;
--   · su historial NO se borra: entradas, salidas, kardex, compras y precios se conservan;
--   · si se reactiva, vuelve con la cantidad que tenía.
-- (Un producto que también usa el otro negocio se sigue quitando solo del catálogo propio, con stock en 0.)
-- =============================================================================

create or replace function public.fn_baja_producto(p_producto uuid, p_activo boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not fn_puede('catalogo', 'escribir') or not fn_producto_es_mio(p_producto) then
    raise exception 'No autorizado: el producto lo administra el almacén de su negocio';
  end if;
  if not p_activo and fn_producto_compartido(p_producto) then
    -- lo usa también el otro negocio: solo se quita del catálogo propio (su stock aquí debe estar en 0)
    if exists (select 1 from stock s join almacen a on a.id = s.almacen_id
                where s.producto_id = p_producto and s.cantidad <> 0 and array[a.local_id] <@ fn_mis_locales()) then
      raise exception 'Este producto también lo usa el otro negocio: para quitarlo de su catálogo, primero deje su stock en 0';
    end if;
    delete from producto_almacen pa using almacen a
     where pa.producto_id = p_producto and a.id = pa.almacen_id and array[a.local_id] <@ fn_mis_locales();
    delete from producto_local where producto_id = p_producto and array[local_id] <@ fn_mis_locales();
    return;
  end if;
  -- de baja tenga o no cantidad: el producto se oculta y su historial queda
  update producto set activo = p_activo, updated_at = now() where id = p_producto;
end $$;

-- Los lotes de un producto dado de baja ya no salen en vencimientos ni en el valor de lo vencido
create or replace view public.v_lote_fifo with (security_invoker = true) as
select lo.id, lo.producto_id, p.nombre as producto, lo.almacen_id, a.nombre as almacen, a.local_id,
       lo.fecha_ingreso, lo.fecha_vencimiento, lo.cantidad_inicial, lo.cantidad_disponible, lo.costo_unitario,
       (current_date - lo.fecha_ingreso::date) as dias_en_almacen,
       (lo.fecha_vencimiento - current_date) as dias_para_vencer,
       row_number() over (partition by lo.producto_id, lo.almacen_id order by lo.fecha_vencimiento nulls last, lo.fecha_ingreso) as orden_salida,
       case when lo.fecha_vencimiento < current_date then 'vencido'
            when lo.fecha_vencimiento <= current_date + coalesce(pa.dias_aviso_vencimiento, 30) then 'por_vencer'
            else 'vigente' end as estado,
       pa.codigo as codigo_almacen,
       coalesce(pa.dias_aviso_vencimiento, 30) as dias_aviso
from public.lote lo
join public.producto p on p.id = lo.producto_id and p.activo
join public.almacen a on a.id = lo.almacen_id
left join public.producto_almacen pa on pa.producto_id = lo.producto_id and pa.almacen_id = lo.almacen_id
where lo.cantidad_disponible > 0;

notify pgrst, 'reload schema';
