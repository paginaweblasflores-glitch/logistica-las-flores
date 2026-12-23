-- 146 · Verduras: el precio es lo que Compras PAGÓ por todo el producto (4 KG = S/ 32), ya no «por KG». El total del día es la suma
-- de lo pagado y no depende del peso. Una compra está finalizada cuando no le falta ningún precio. Requiere la 145. Se puede volver a ejecutar.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pd_item' and column_name = 'precio_unidad') then
    -- precios anotados antes «por unidad»: pasan a lo pagado (si aún no se pesaba, con la cantidad pedida)
    update pd_item i set precio = coalesce(i.total, case when i.precio_unidad = i.unidad then
        round(i.precio * (select sum(l.cantidad) from pd_linea l where l.pedido_id = i.pedido_id and l.producto_id = i.producto_id and l.unidad = i.unidad), 2) end)
     where i.precio is not null or i.total is not null;
    alter table pd_item drop column total, drop column precio_unidad;
    alter table pd_item add column total numeric(14,2) generated always as (coalesce(precio, case when ingreso = 0 then 0 end)) stored;   -- no llegó: no lleva precio
  end if;
end $$;

-- igual que en la 145, sin la unidad del precio
create or replace function public.fn_pd_pedido(p_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_papel text := fn_pd_papel(); v pd_pedido;
begin
  perform fn_pd_exigir('compras', 'produccion', 'logistica');
  if p_id is not null then select * into v from pd_pedido where id = p_id; end if;
  if v.id is null then select * into v from pd_pedido where estado <> 'conforme' and (v_papel <> 'compras' or estado = 'abierto') order by estado = 'abierto', fecha, numero limit 1; end if;
  return jsonb_build_object(
    'pedido', jsonb_build_object('id', v.id, 'numero', v.numero, 'estado', v.estado, 'fecha', v.fecha, 'conforme_at', v.conforme_at),
    'pedidos', (select jsonb_agg(jsonb_build_object('id', d.id, 'numero', d.numero, 'estado', d.estado, 'fecha', d.fecha) order by d.estado <> 'abierto', d.fecha desc, d.numero desc)
                  from (select * from pd_pedido order by estado <> 'abierto', fecha desc, numero desc limit 60) d),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('producto_id', g.producto_id, 'nombre', p.nombre, 'unidad', g.unidad, 'pedido', g.cantidad,
                 'ingreso', i.ingreso, 'ingreso_unidad', i.ingreso_unidad, 'precio', i.precio,
                 'observacion', i.observacion, 'total', i.total,
                 'areas', case when v_papel = 'compras' then '[]'::jsonb else g.areas end) order by p.nombre, g.unidad), '[]')     -- Compras ve solo el total
                from (select l.producto_id, l.unidad, sum(l.cantidad) cantidad,
                             jsonb_agg(jsonb_build_object('area', a.nombre, 'cantidad', l.cantidad) order by a.orden) areas
                        from pd_linea l join pd_area a on a.id = l.area_id where l.pedido_id = v.id group by 1, 2) g
                join pd_producto p on p.id = g.producto_id
                left join pd_item i on i.pedido_id = v.id and i.producto_id = g.producto_id and i.unidad = g.unidad));
end $$;

drop function if exists public.fn_pd_precio(uuid, uuid, text, numeric, text, text);
create or replace function public.fn_pd_precio(p_pedido uuid, p_producto uuid, p_unidad text, p_precio numeric, p_observacion text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform fn_pd_exigir('compras');
  update pd_item set precio = p_precio, observacion = nullif(btrim(p_observacion), '')
   where pedido_id = p_pedido and producto_id = p_producto and unidad = p_unidad;
  if not found then raise exception 'Ese producto no está en un pedido cerrado.'; end if;
end $$;

-- las compras cerradas y cuántos precios les faltan
create or replace function public.fn_pd_compras(p_desde integer default 0, p_limite integer default 20) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform fn_pd_exigir('compras');
  return jsonb_build_object('total', (select count(*) from pd_pedido where estado <> 'abierto'),
    'compras', (select coalesce(jsonb_agg(to_jsonb(x) order by x.fecha desc, x.numero desc), '[]')
      from (select d.id, d.numero, d.fecha, count(*) productos, count(*) filter (where i.total is null) sin_precio
              from (select * from pd_pedido where estado <> 'abierto' order by fecha desc, numero desc limit least(greatest(p_limite, 1), 500) offset greatest(p_desde, 0)) d
              join pd_item i on i.pedido_id = d.id group by d.id, d.numero, d.fecha) x));
end $$;
revoke execute on function public.fn_pd_precio(uuid, uuid, text, numeric, text), public.fn_pd_compras(integer, integer) from public, anon;
grant execute on function public.fn_pd_precio(uuid, uuid, text, numeric, text), public.fn_pd_compras(integer, integer) to authenticated;
notify pgrst, 'reload schema';

-- Resultado: cada compra cerrada con lo pagado y los precios que le faltan
select d.numero, d.fecha, count(*) as productos, count(*) filter (where i.total is null) as sin_precio, coalesce(sum(i.total), 0) as pagado
  from public.pd_pedido d join public.pd_item i on i.pedido_id = d.id group by d.id order by d.numero desc;
