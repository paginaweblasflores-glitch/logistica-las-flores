-- 147 · Compras guarda los precios y observaciones de toda la compra con un solo botón: entran todos o ninguno.
-- Requiere la 146. Se puede volver a ejecutar. No cambia ningún precio.
create or replace function public.fn_pd_precios(p_pedido uuid, p_items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  perform fn_pd_exigir('compras');
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then raise exception 'No hay cambios por guardar.'; end if;
  if exists (select 1 from jsonb_to_recordset(p_items) x(precio numeric) where x.precio < 0 or x.precio >= 1000000) then raise exception 'Revise los precios: hay uno que no es válido.'; end if;
  update pd_item i set precio = x.precio, observacion = nullif(btrim(left(x.observacion, 200)), '')
    from jsonb_to_recordset(p_items) x(producto uuid, unidad text, precio numeric, observacion text)
   where i.pedido_id = p_pedido and i.producto_id = x.producto and i.unidad = x.unidad;
  get diagnostics n = row_count;
  if n <> jsonb_array_length(p_items) then raise exception 'Hay un producto que no está en esta compra. Recargue la página.'; end if;
end $$;
revoke execute on function public.fn_pd_precios(uuid, jsonb) from public, anon;
grant execute on function public.fn_pd_precios(uuid, jsonb) to authenticated;
drop function if exists public.fn_pd_precio(uuid, uuid, text, numeric, text);     -- el guardado fila por fila ya no se usa
notify pgrst, 'reload schema';

select 'listo' as resultado;
