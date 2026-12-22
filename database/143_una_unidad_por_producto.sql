-- 143 · Verduras: cada producto tiene UNA sola unidad (la del catálogo), para que Compras vea una sola fila con el total de todas las áreas.
-- Los productos en KG también se pueden pedir en gramos: se suman igual. Requiere la 141. Se puede volver a ejecutar. No borra pedidos.
update public.pd_producto set unidad = 'KG' where unidad = 'G';

-- lo que se ofrece al pedir: la unidad del catálogo (en KG, recuerda si el área suele escribirlo en gramos)
create or replace function public.fn_pd_area() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_area uuid := fn_pd_mi_area();
begin
  perform fn_pd_exigir('area');
  return jsonb_build_object(
    'area', (select nombre from pd_area where id = v_area),
    'productos', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'unidad', case when p.unidad = 'KG' and h.unidad = 'G' then 'G' else p.unidad end) order by p.nombre), '[]')
                    from pd_producto p left join pd_habitual h on h.producto_id = p.id and h.area_id = v_area),
    'lineas', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'producto_id', l.producto_id, 'nombre', p.nombre, 'cantidad', l.cantidad, 'unidad', l.unidad) order by l.created_at), '[]')
                 from pd_linea l join pd_producto p on p.id = l.producto_id join pd_pedido d on d.id = l.pedido_id and d.estado = 'abierto' where l.area_id = v_area));
end $$;

-- igual que en la 141, pero solo acepta la unidad del producto
create or replace function public.fn_pd_pedir_lista(p_lineas jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare l record; v_area uuid := fn_pd_mi_area(); v_pedido uuid; v_nombre text; v_unidad text; v_c numeric; n integer := 0;
begin
  perform fn_pd_exigir('area');
  if jsonb_typeof(p_lineas) is distinct from 'array' or jsonb_array_length(p_lineas) = 0 then raise exception 'Agregue al menos un producto.'; end if;
  if jsonb_array_length(p_lineas) > 200 then raise exception 'Son demasiados productos en un solo envío.'; end if;
  -- si Compras cierra el pedido en este mismo momento, se espera y se usa el siguiente
  for i in 1..3 loop
    select id into v_pedido from pd_pedido where estado = 'abierto' for share;
    exit when v_pedido is not null;
  end loop;
  if v_pedido is null then raise exception 'Vuelva a intentar.'; end if;
  for l in select x.producto, x.cantidad, x.unidad from jsonb_to_recordset(p_lineas) x(producto uuid, cantidad numeric, unidad text) order by x.producto loop
    select nombre, unidad into v_nombre, v_unidad from pd_producto where id = l.producto;
    if v_nombre is null then raise exception 'Elija el producto de la lista.'; end if;
    if fn_pd_unidad(l.unidad) is distinct from v_unidad then raise exception '% se pide en %.', v_nombre, case v_unidad when 'KG' then 'KG o gramos' else lower(v_unidad) end; end if;
    v_c := fn_pd_cantidad(l.cantidad, l.unidad);
    if v_c is null or v_c <= 0 then raise exception 'Escriba la cantidad de %.', v_nombre; end if;
    if v_c >= 10000 then raise exception 'La cantidad de % es demasiado grande.', v_nombre; end if;
    insert into pd_linea (pedido_id, area_id, producto_id, cantidad, unidad) values (v_pedido, v_area, l.producto, v_c, fn_pd_unidad(l.unidad))
    on conflict (pedido_id, area_id, producto_id, unidad) do update set cantidad = pd_linea.cantidad + excluded.cantidad;
    insert into pd_habitual (area_id, producto_id, unidad) values (v_area, l.producto, l.unidad)
    on conflict (area_id, producto_id) do update set unidad = excluded.unidad;      -- la próxima vez sale esa unidad
    n := n + 1;
  end loop;
  return n;
end $$;

-- igual que en la 141, sin gramos ni soles como unidad del producto
create or replace function public.fn_pd_producto(p_nombre text, p_unidad text default 'KG') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_n text := upper(regexp_replace(btrim(coalesce(p_nombre, '')), '\s+', ' ', 'g')); v pd_producto; v_nuevo boolean := true;
begin
  perform fn_pd_exigir('area');
  if length(v_n) < 3 then raise exception 'Escriba el nombre del producto.'; end if;
  if length(v_n) > 60 then raise exception 'El nombre es muy largo (máximo 60 letras).'; end if;
  if v_n ~ '\d' or fn_normalizar(v_n) ~ '\m(kilos?|kg|kgs|gramos?|grs?|atados?|sacos?|cajas?|unidad|unidades|und|packs?|potes?|bolsas?|soles)\M' then
    raise exception 'Escriba solo el nombre del producto: la cantidad y la unidad van en su propio campo.';
  end if;
  if p_unidad is null or p_unidad not in ('KG', 'Unidad', 'Atado', 'Pack', 'Saco', 'Caja', 'Pote', 'Bolsa') then raise exception 'Elija la unidad.'; end if;
  insert into pd_producto (nombre, clave, unidad) values (v_n, fn_pd_clave(v_n), p_unidad) on conflict (clave) do nothing returning * into v;
  if v.id is null then v_nuevo := false; select * into v from pd_producto where clave = fn_pd_clave(v_n); end if;
  return jsonb_build_object('id', v.id, 'nombre', v.nombre, 'unidad', v.unidad, 'nuevo', v_nuevo);
end $$;

-- el envío de uno en uno (140) aceptaba cualquier unidad: ya no se usa
revoke execute on function public.fn_pd_pedir(uuid, numeric, text) from public, anon, authenticated;
notify pgrst, 'reload schema';

-- Resultado: «filas_repetidas» son los productos del pedido abierto que ya se habían pedido en otra unidad (0 = todo en una sola fila)
select 'listo' as resultado, (select count(*) from public.pd_producto) as productos,
       (select count(*) from public.pd_linea l join public.pd_pedido d on d.id = l.pedido_id and d.estado = 'abierto'
          join public.pd_producto p on p.id = l.producto_id where l.unidad <> p.unidad) as filas_repetidas;
