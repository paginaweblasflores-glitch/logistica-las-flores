-- 148 · Producción ve las compras en una tabla (por verificar / conforme), igual que Compras. Requiere la 146.
-- Se puede volver a ejecutar. No cambia ningún pedido.
create or replace function public.fn_pd_compras(p_desde integer default 0, p_limite integer default 20) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform fn_pd_exigir('compras', 'produccion');
  return jsonb_build_object('total', (select count(*) from pd_pedido where estado <> 'abierto'),
    'compras', (select coalesce(jsonb_agg(to_jsonb(x) order by x.fecha desc, x.numero desc), '[]')
      from (select d.id, d.numero, d.fecha, d.estado, count(*) productos, count(*) filter (where i.total is null) sin_precio, count(*) filter (where i.ingreso is null) por_verificar
              from (select * from pd_pedido where estado <> 'abierto' order by fecha desc, numero desc limit least(greatest(p_limite, 1), 500) offset greatest(p_desde, 0)) d
              join pd_item i on i.pedido_id = d.id group by d.id, d.numero, d.fecha, d.estado) x));
end $$;
notify pgrst, 'reload schema';

-- Resultado: cada compra y lo que falta verificar
select d.numero, d.fecha, d.estado, count(*) as productos, count(*) filter (where i.ingreso is null) as por_verificar
  from public.pd_pedido d join public.pd_item i on i.pedido_id = d.id group by d.id order by d.numero desc;
