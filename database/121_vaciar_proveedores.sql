-- =============================================================================
-- 121 · Vaciar la lista de proveedores (Fernanda los registrará de nuevo desde cero)
--  · Los proveedores que nunca se usaron se BORRAN.
--  · Los que ya tienen historial (compras, cotizaciones, precios, documentos, fletes) NO se pueden borrar sin que
--    esas compras y entradas pierdan el nombre del proveedor: quedan INACTIVOS. No salen en la lista de
--    Proveedores ni en los buscadores de cotizaciones y compras, pero sus compras y entradas siguen mostrando el
--    nombre tal cual. Si Fernanda vuelve a registrar uno con el mismo RUC, el sistema lo reactiva con sus datos
--    nuevos y su historial vuelve a quedar unido.
--  · Las entradas, salidas y compras NO se tocan.
-- Ejecutar una vez en Supabase → SQL Editor. Es reejecutable.
-- =============================================================================
do $$
declare r record; v_borrados int := 0; v_inactivos int := 0;
begin
  for r in select id from public.proveedor loop
    begin
      delete from public.proveedor where id = r.id;
      v_borrados := v_borrados + 1;
    exception when foreign_key_violation then
      update public.proveedor set activo = false where id = r.id;
      v_inactivos := v_inactivos + 1;
    end;
  end loop;
  raise notice 'Proveedores borrados: % · quedaron inactivos (tienen historial): %', v_borrados, v_inactivos;
end $$;

-- Verificación: activos debe salir 0
select count(*) filter (where activo) as activos,
       count(*) filter (where not activo) as inactivos_con_historial
from public.proveedor;
