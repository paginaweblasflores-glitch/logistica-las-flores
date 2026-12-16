-- =============================================================================
--  119_proveedores_comprobante_guia.sql
--  Proveedores como en el Excel «BASE DE DATOS PROVEEDORES»:
--   · dos datos nuevos: comprobante que emite (factura / boleta / nota de venta / recibo) y si entrega guía
--   · «Eliminar» desde la tabla: se borra si nunca se usó; si tiene compras o cotizaciones queda inactivo
--  La carga de los proveedores del Excel está en 119b_carga_proveedores.local.sql (no se sube: tiene teléfonos
--  y nombres de personas). Ejecutar primero este y luego ese.
--  Ejecutar una vez en Supabase → SQL Editor. Es reejecutable.
-- =============================================================================
alter table public.proveedor add column if not exists comprobante text;
alter table public.proveedor drop constraint if exists proveedor_comprobante_check;
alter table public.proveedor add constraint proveedor_comprobante_check
  check (comprobante is null or comprobante in ('factura', 'boleta', 'nota_venta', 'recibo'));
alter table public.proveedor add column if not exists emite_guia boolean not null default false;

-- Eliminar: si nunca se usó se borra; si tiene historial (compras, cotizaciones, precios…) queda inactivo
create or replace function public.fn_eliminar_proveedor(p_id uuid) returns text
language plpgsql set search_path = public as $$
begin
  if not fn_puede('proveedores', 'escribir') then raise exception 'No tiene permiso para eliminar proveedores.'; end if;
  begin
    delete from proveedor where id = p_id;
    if not found then raise exception 'El proveedor ya no existe.'; end if;
    return 'eliminado';
  exception when foreign_key_violation then
    update proveedor set activo = false where id = p_id;
    return 'inactivo';
  end;
end $$;
grant execute on function public.fn_eliminar_proveedor(uuid) to authenticated;

notify pgrst, 'reload schema';
