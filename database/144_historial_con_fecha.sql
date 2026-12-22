-- 144 · Historial de verduras del área con número y fecha de envío, como en Requerimientos. Requiere la 141. Solo cambia lo que se muestra.
create or replace function public.fn_pd_historial(p_desde integer default 0, p_limite integer default 20) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_area uuid := fn_pd_mi_area();
begin
  perform fn_pd_exigir('area');
  return (with m as (select d.id, d.numero, d.fecha, d.estado = 'abierto' abierto, count(*) productos, min(l.created_at) enviado
                       from pd_linea l join pd_pedido d on d.id = l.pedido_id where l.area_id = v_area group by d.id)
    select jsonb_build_object('area', (select nombre from pd_area where id = v_area), 'total', (select count(*) from m),
      'pedidos', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'numero', x.numero, 'enviado', x.enviado, 'fecha', x.fecha, 'abierto', x.abierto, 'productos', x.productos) order by x.abierto desc, x.fecha desc, x.numero desc), '[]')
                    from (select * from m order by abierto desc, fecha desc, numero desc limit least(greatest(p_limite, 1), 500) offset greatest(p_desde, 0)) x)));
end $$;

create or replace function public.fn_pd_mi_pedido(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_area uuid := fn_pd_mi_area();
begin
  perform fn_pd_exigir('area');
  return (select jsonb_build_object('area', a.nombre, 'numero', d.numero, 'enviado', min(l.created_at), 'fecha', d.fecha, 'abierto', d.estado = 'abierto',
            'lineas', jsonb_agg(jsonb_build_object('nombre', p.nombre, 'cantidad', l.cantidad, 'unidad', l.unidad) order by p.nombre, l.unidad))
            from pd_pedido d join pd_linea l on l.pedido_id = d.id and l.area_id = v_area join pd_producto p on p.id = l.producto_id join pd_area a on a.id = v_area
           where d.id = p_id group by d.id, a.nombre);
end $$;

notify pgrst, 'reload schema';

-- Resultado: los pedidos con la fecha en que cada área empezó a enviarlos
select d.numero, a.nombre as area, min(l.created_at) at time zone 'America/Lima' as enviado, count(*) as productos, d.estado
  from public.pd_linea l join public.pd_pedido d on d.id = l.pedido_id join public.pd_area a on a.id = l.area_id
 group by d.id, a.id order by d.numero desc, a.orden;
