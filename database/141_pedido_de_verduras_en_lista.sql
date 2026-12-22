-- 141 · Pedido de verduras: el área arma su lista y la envía completa (o entran todos los productos o ninguno).
-- Requiere la 140. Se puede volver a ejecutar. No borra ni cambia ningún pedido.
create or replace function public.fn_pd_pedir_lista(p_lineas jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare l record; v_area uuid := fn_pd_mi_area(); v_nombre text; n integer := 0;
begin
  perform fn_pd_exigir('area');
  if jsonb_typeof(p_lineas) is distinct from 'array' or jsonb_array_length(p_lineas) = 0 then raise exception 'Agregue al menos un producto.'; end if;
  if jsonb_array_length(p_lineas) > 200 then raise exception 'Son demasiados productos en un solo envío.'; end if;
  -- mientras se guarda, Compras no puede cerrar el pedido
  perform 1 from pd_pedido where estado = 'abierto' for share;
  for l in select x.producto, x.cantidad, x.unidad from jsonb_to_recordset(p_lineas) x(producto uuid, cantidad numeric, unidad text) loop
    select nombre into v_nombre from pd_producto where id = l.producto;
    if exists (select 1 from pd_linea y join pd_pedido d on d.id = y.pedido_id and d.estado = 'abierto'
                where y.area_id = v_area and y.producto_id = l.producto and y.unidad = fn_pd_unidad(l.unidad)) then
      raise exception '% ya está en su pedido: ábralo y cambie ahí la cantidad.', v_nombre;
    end if;
    perform fn_pd_pedir(l.producto, l.cantidad, l.unidad);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.fn_pd_pedir_lista(jsonb) from public, anon;
grant execute on function public.fn_pd_pedir_lista(jsonb) to authenticated;
notify pgrst, 'reload schema';

-- Resultado: una fila que dice «listo»
select 'listo' as resultado, count(*) as funciones from pg_proc where proname = 'fn_pd_pedir_lista';
