-- 159 · Compra de carnes: el precio del mes también se puede quitar (dejar vacío) si se escribió por error.
create or replace function public.fn_prod_precio_mes(p_producto uuid, p_mes date, p_precio numeric) returns int language plpgsql security invoker set search_path = public as $$
declare n int;
begin
  perform fn_prod_exigir();
  if p_precio <= 0 then raise exception 'El precio debe ser mayor que cero.'; end if;   -- vacío: se quita
  if not exists (select 1 from prod_producto where id = p_producto and cuaderno = 'carne') then raise exception 'El precio de la papa se escribe en cada compra.'; end if;
  update prod_movimiento m set precio = p_precio, total = round(p_precio * v.medida, 2) from v_prod_mov v
   where v.id = m.id and m.producto_id = p_producto and m.tipo = 'ingreso' and v.dia >= date_trunc('month', p_mes)::date and v.dia < (date_trunc('month', p_mes) + interval '1 month')::date;
  get diagnostics n = row_count;
  return n;
end $$;

notify pgrst, 'reload schema';
select 'Ya se puede quitar un precio' as resultado;
