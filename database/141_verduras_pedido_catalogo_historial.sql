-- 141 · Verduras de las áreas en 3 módulos: Pedido (se envía la lista completa), Catálogo (un nombre único para todas) e Historial.
-- Requiere la 140. Se puede volver a ejecutar. No borra ni cambia ningún pedido ni producto.

-- ── Pedido: todos los productos de la lista o ninguno ─────────────────────────
-- lo enviado no se edita: si el área vuelve a pedir un producto antes de que Compras cierre, se suma
create or replace function public.fn_pd_pedir_lista(p_lineas jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare l record; v_area uuid := fn_pd_mi_area(); v_pedido uuid; v_nombre text; v_c numeric; n integer := 0;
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
    select nombre into v_nombre from pd_producto where id = l.producto;
    if v_nombre is null then raise exception 'Elija el producto de la lista.'; end if;
    if l.unidad is null or l.unidad not in ('KG', 'G', 'Unidad', 'Atado', 'Pack', 'Saco', 'Caja', 'Pote', 'Bolsa', 'Soles') then raise exception 'Elija la unidad de %.', v_nombre; end if;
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

-- ── Catálogo: el mismo para todas las áreas; se agrega, no se edita ni se elimina ──
create or replace function public.fn_pd_catalogo() returns table (id uuid, nombre text, unidad text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform fn_pd_exigir('area');
  return query select p.id, p.nombre, p.unidad from pd_producto p order by p.nombre;
end $$;

-- igual que en la 140, y además dice si es nuevo o ya existía (tildes, mayúsculas, plural)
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
  if p_unidad is null or p_unidad not in ('KG', 'G', 'Unidad', 'Atado', 'Pack', 'Saco', 'Caja', 'Pote', 'Bolsa', 'Soles') then raise exception 'Elija la unidad.'; end if;
  insert into pd_producto (nombre, clave, unidad) values (v_n, fn_pd_clave(v_n), p_unidad) on conflict (clave) do nothing returning * into v;
  if v.id is null then v_nuevo := false; select * into v from pd_producto where clave = fn_pd_clave(v_n); end if;
  return jsonb_build_object('id', v.id, 'nombre', v.nombre, 'unidad', v.unidad, 'nuevo', v_nuevo);
end $$;

-- ── Historial del área: sus pedidos y lo que pidió en cada uno (sin lo que llegó ni precios) ──
create or replace function public.fn_pd_historial(p_desde integer default 0, p_limite integer default 20) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_area uuid := fn_pd_mi_area();
begin
  perform fn_pd_exigir('area');
  return (with m as (select d.id, d.numero, d.fecha, d.estado = 'abierto' abierto, count(*) productos
                       from pd_linea l join pd_pedido d on d.id = l.pedido_id where l.area_id = v_area group by d.id)
    select jsonb_build_object('area', (select nombre from pd_area where id = v_area), 'total', (select count(*) from m),
      'pedidos', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'fecha', x.fecha, 'abierto', x.abierto, 'productos', x.productos) order by x.abierto desc, x.fecha desc, x.numero desc), '[]')
                    from (select * from m order by abierto desc, fecha desc, numero desc limit least(greatest(p_limite, 1), 500) offset greatest(p_desde, 0)) x)));
end $$;

create or replace function public.fn_pd_mi_pedido(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_area uuid := fn_pd_mi_area();
begin
  perform fn_pd_exigir('area');
  return (select jsonb_build_object('area', a.nombre, 'fecha', d.fecha, 'abierto', d.estado = 'abierto',
            'lineas', jsonb_agg(jsonb_build_object('nombre', p.nombre, 'cantidad', l.cantidad, 'unidad', l.unidad) order by p.nombre, l.unidad))
            from pd_pedido d join pd_linea l on l.pedido_id = d.id and l.area_id = v_area join pd_producto p on p.id = l.producto_id join pd_area a on a.id = v_area
           where d.id = p_id group by d.id, a.nombre);
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure s from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('fn_pd_pedir_lista', 'fn_pd_catalogo', 'fn_pd_producto', 'fn_pd_historial', 'fn_pd_mi_pedido') loop
    execute format('revoke execute on function %s from public, anon', f.s);
    execute format('grant execute on function %s to authenticated', f.s);
  end loop;
end $$;
notify pgrst, 'reload schema';

-- Resultado: una fila «listo», con 5 funciones y los productos del catálogo
select 'listo' as resultado, (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
         and proname in ('fn_pd_pedir_lista', 'fn_pd_catalogo', 'fn_pd_producto', 'fn_pd_historial', 'fn_pd_mi_pedido')) as funciones,
       (select count(*) from public.pd_producto) as productos;
