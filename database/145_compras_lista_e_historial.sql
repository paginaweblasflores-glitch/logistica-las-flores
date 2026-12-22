-- 145 · Compras en dos módulos: «Lista de compras» (el pedido abierto) e «Historial» (las compras cerradas). Requiere la 140.
-- Se puede volver a ejecutar. No cambia ningún pedido.

-- igual que en la 140, pero a Compras, sin elegir, le entrega siempre el pedido abierto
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
                 'ingreso', i.ingreso, 'ingreso_unidad', i.ingreso_unidad, 'precio', i.precio, 'precio_unidad', i.precio_unidad,
                 'observacion', i.observacion, 'total', i.total,
                 'areas', case when v_papel = 'compras' then '[]'::jsonb else g.areas end) order by p.nombre, g.unidad), '[]')     -- Compras ve solo el total
                from (select l.producto_id, l.unidad, sum(l.cantidad) cantidad,
                             jsonb_agg(jsonb_build_object('area', a.nombre, 'cantidad', l.cantidad) order by a.orden) areas
                        from pd_linea l join pd_area a on a.id = l.area_id where l.pedido_id = v.id group by 1, 2) g
                join pd_producto p on p.id = g.producto_id
                left join pd_item i on i.pedido_id = v.id and i.producto_id = g.producto_id and i.unidad = g.unidad));
end $$;

-- las compras cerradas, con lo que falta (sin precio: sin él no hay total, o llegó en otra unidad)
create or replace function public.fn_pd_compras(p_desde integer default 0, p_limite integer default 20) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform fn_pd_exigir('compras');
  return jsonb_build_object('total', (select count(*) from pd_pedido where estado <> 'abierto'),
    'compras', (select coalesce(jsonb_agg(to_jsonb(x) order by x.fecha desc, x.numero desc), '[]')
      from (select d.id, d.numero, d.fecha, d.estado, count(*) productos, sum(i.total) total,
                   count(*) filter (where i.total is null and coalesce(i.ingreso_unidad, i.unidad) <> 'Soles' and (i.precio is null or i.ingreso is not null)) sin_precio
              from (select * from pd_pedido where estado <> 'abierto' order by fecha desc, numero desc limit least(greatest(p_limite, 1), 500) offset greatest(p_desde, 0)) d
              join pd_item i on i.pedido_id = d.id group by d.id, d.numero, d.fecha, d.estado) x));
end $$;
revoke execute on function public.fn_pd_compras(integer, integer) from public, anon;
grant execute on function public.fn_pd_compras(integer, integer) to authenticated;
notify pgrst, 'reload schema';

-- Resultado: las compras cerradas que saldrán en el Historial
select 'listo' as resultado, count(*) filter (where estado <> 'abierto') as compras_cerradas from public.pd_pedido;
