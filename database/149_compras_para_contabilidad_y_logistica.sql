-- 149 · Contabilidad y Logística ven las compras de verduras en una tabla por pedido y su detalle. Requiere la 148.
-- Contabilidad: solo las conformes con todos sus precios, sin las áreas. Logística: todas, y primero el pedido abierto.
-- Se puede volver a ejecutar. No cambia ningún pedido.

-- un pedido (sin elegir: el abierto); null si no existe o no le toca verlo
create or replace function public.fn_pd_pedido(p_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_papel text := fn_pd_papel(); v pd_pedido;
begin
  perform fn_pd_exigir('compras', 'produccion', 'logistica', 'contabilidad');
  select * into v from pd_pedido where case when p_id is null then estado = 'abierto' else id = p_id end;
  if v.id is null then return null; end if;
  -- Contabilidad: solo lo conforme y con todos sus precios
  if v_papel = 'contabilidad' and (v.estado <> 'conforme' or exists (select 1 from pd_item where pedido_id = v.id and total is null)) then return null; end if;
  return jsonb_build_object(
    'pedido', jsonb_build_object('id', v.id, 'numero', v.numero, 'estado', v.estado, 'fecha', v.fecha, 'conforme_at', v.conforme_at),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('producto_id', g.producto_id, 'nombre', p.nombre, 'unidad', g.unidad, 'pedido', g.cantidad,
                 'ingreso', i.ingreso, 'ingreso_unidad', i.ingreso_unidad, 'precio', i.precio,
                 'observacion', i.observacion, 'total', i.total,
                 'areas', case when v_papel in ('compras', 'contabilidad') then '[]'::jsonb else g.areas end) order by p.nombre, g.unidad), '[]')     -- Compras y Contabilidad ven solo el total
                from (select l.producto_id, l.unidad, sum(l.cantidad) cantidad,
                             jsonb_agg(jsonb_build_object('area', a.nombre, 'cantidad', l.cantidad) order by a.orden) areas
                        from pd_linea l join pd_area a on a.id = l.area_id where l.pedido_id = v.id group by 1, 2) g
                join pd_producto p on p.id = g.producto_id
                left join pd_item i on i.pedido_id = v.id and i.producto_id = g.producto_id and i.unidad = g.unidad));
end $$;

create or replace function public.fn_pd_libro(p_desde date, p_hasta date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_todo boolean := fn_pd_papel() = 'logistica';
begin
  perform fn_pd_exigir('contabilidad', 'logistica');
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.estado = 'abierto' desc, x.fecha desc, x.numero desc), '[]') from (
    select d.id, d.numero, d.fecha, d.estado, count(*) productos, count(*) filter (where i.total is null) sin_precio, sum(i.total) total
      from pd_pedido d join pd_item i on i.pedido_id = d.id
     where d.fecha between p_desde and p_hasta and (v_todo or d.estado = 'conforme')
     group by d.id having v_todo or count(*) = count(i.total)
    union all
    select d.id, d.numero, d.fecha, d.estado, count(distinct l.producto_id), 0, null
      from pd_pedido d join pd_linea l on l.pedido_id = d.id where v_todo and d.estado = 'abierto' group by d.id) x);
end $$;
revoke execute on function public.fn_pd_libro(date, date) from public, anon;
grant execute on function public.fn_pd_libro(date, date) to authenticated;
drop function if exists public.fn_pd_totales(date, date);      -- el total suelto por día ya no se usa
notify pgrst, 'reload schema';

-- Resultado: lo que ya ve Contabilidad
select d.numero, d.fecha, count(*) as productos, sum(i.total) as total, d.estado = 'conforme' and count(*) = count(i.total) as la_ve_contabilidad
  from public.pd_pedido d join public.pd_item i on i.pedido_id = d.id group by d.id order by d.numero desc;
