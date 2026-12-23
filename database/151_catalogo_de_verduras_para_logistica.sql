-- 151 · Logística ve el catálogo de verduras y lo mantiene: agrega, cambia el nombre o la unidad y elimina. Vale para todas las áreas.
-- Las áreas siguen igual: ven el catálogo y agregan. Requiere la 149. Se puede volver a ejecutar. No borra ningún producto.
-- Eliminar: si el producto nunca se pidió, se borra; si ya se pidió, solo sale del catálogo y las compras anteriores lo conservan.
alter table public.pd_producto add column if not exists activo boolean not null default true;

create or replace function public.fn_pd_exigir_edicion() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  perform fn_pd_exigir('logistica');
  if (select rol from usuario where id = auth.uid()) = 'consulta' then raise exception 'Su usuario solo puede consultar.'; end if;
end $$;

-- revisa el nombre y la unidad, y devuelve el nombre como se guarda
create or replace function public.fn_pd_validar_producto(p_nombre text, p_unidad text) returns text
language plpgsql immutable set search_path = public as $$
declare v_n text := upper(regexp_replace(btrim(coalesce(p_nombre, '')), '\s+', ' ', 'g'));
begin
  if length(v_n) < 3 then raise exception 'Escriba el nombre del producto.'; end if;
  if length(v_n) > 60 then raise exception 'El nombre es muy largo (máximo 60 letras).'; end if;
  if v_n ~ '\d' or fn_normalizar(v_n) ~ '\m(kilos?|kg|kgs|gramos?|grs?|atados?|sacos?|cajas?|unidad|unidades|und|packs?|potes?|bolsas?|soles)\M' then
    raise exception 'Escriba solo el nombre del producto: la cantidad y la unidad van en su propio campo.';
  end if;
  if p_unidad is null or p_unidad not in ('KG', 'Unidad', 'Atado', 'Pack', 'Saco', 'Caja', 'Pote', 'Bolsa') then raise exception 'Elija la unidad.'; end if;
  return v_n;
end $$;
revoke execute on function public.fn_pd_exigir_edicion(), public.fn_pd_validar_producto(text, text) from public, anon, authenticated;

create or replace function public.fn_pd_catalogo() returns table (id uuid, nombre text, unidad text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform fn_pd_exigir('area', 'logistica');
  return query select p.id, p.nombre, p.unidad from pd_producto p where p.activo order by p.nombre;
end $$;

-- igual que en la 143, y también para Logística
create or replace function public.fn_pd_producto(p_nombre text, p_unidad text default 'KG') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_n text; v pd_producto; v_nuevo boolean := true;
begin
  if fn_pd_papel() is distinct from 'area' then perform fn_pd_exigir_edicion(); end if;
  v_n := fn_pd_validar_producto(p_nombre, p_unidad);
  insert into pd_producto (nombre, clave, unidad) values (v_n, fn_pd_clave(v_n), p_unidad) on conflict (clave) do nothing returning * into v;
  if v.id is null then v_nuevo := false; select * into v from pd_producto where clave = fn_pd_clave(v_n); end if;
  return jsonb_build_object('id', v.id, 'nombre', v.nombre, 'unidad', v.unidad, 'nuevo', v_nuevo);
end $$;

create or replace function public.fn_pd_producto_editar(p_id uuid, p_nombre text, p_unidad text) returns void
language plpgsql security definer set search_path = public as $$
declare v_n text; v pd_producto; v_otro text;
begin
  perform fn_pd_exigir_edicion();
  v_n := fn_pd_validar_producto(p_nombre, p_unidad);
  select * into v from pd_producto where id = p_id and activo for update;
  if v.id is null then raise exception 'Ese producto ya no está en el catálogo.'; end if;
  select nombre into v_otro from pd_producto where clave = fn_pd_clave(v_n) and id <> p_id;
  if v_otro is not null then raise exception 'Ya está en el catálogo como «%».', v_otro; end if;
  -- con dos unidades, Compras vería el producto en dos filas
  if p_unidad <> v.unidad and exists (select 1 from pd_linea l join pd_pedido d on d.id = l.pedido_id where l.producto_id = p_id and d.estado = 'abierto') then
    raise exception '% ya está en el pedido abierto. Cambie la unidad cuando Compras lo cierre.', v.nombre;
  end if;
  update pd_producto set nombre = v_n, clave = fn_pd_clave(v_n), unidad = p_unidad where id = p_id;
  if p_unidad <> v.unidad then update pd_habitual set unidad = p_unidad where producto_id = p_id; end if;
end $$;

create or replace function public.fn_pd_producto_eliminar(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform fn_pd_exigir_edicion();
  perform 1 from pd_producto where id = p_id and activo for update;
  if not found then raise exception 'Ese producto ya no está en el catálogo.'; end if;
  if exists (select 1 from pd_linea where producto_id = p_id) or exists (select 1 from pd_item where producto_id = p_id) then
    update pd_producto set activo = false, clave = clave || '#' || id where id = p_id;      -- el nombre queda libre para volver a crearlo
    delete from pd_habitual where producto_id = p_id;
  else
    delete from pd_producto where id = p_id;
  end if;
end $$;

-- igual que en la 143, sin los eliminados
create or replace function public.fn_pd_area() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_area uuid := fn_pd_mi_area();
begin
  perform fn_pd_exigir('area');
  return jsonb_build_object(
    'area', (select nombre from pd_area where id = v_area),
    'productos', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'unidad', case when p.unidad = 'KG' and h.unidad = 'G' then 'G' else p.unidad end) order by p.nombre), '[]')
                    from pd_producto p left join pd_habitual h on h.producto_id = p.id and h.area_id = v_area where p.activo),
    'lineas', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'producto_id', l.producto_id, 'nombre', p.nombre, 'cantidad', l.cantidad, 'unidad', l.unidad) order by l.created_at), '[]')
                 from pd_linea l join pd_producto p on p.id = l.producto_id join pd_pedido d on d.id = l.pedido_id and d.estado = 'abierto' where l.area_id = v_area));
end $$;

create or replace function public.fn_pd_pedir_lista(p_lineas jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare l record; v_area uuid := fn_pd_mi_area(); v_pedido uuid; v_nombre text; v_unidad text; v_activo boolean; v_c numeric; n integer := 0;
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
    select nombre, unidad, activo into v_nombre, v_unidad, v_activo from pd_producto where id = l.producto for share;
    if v_nombre is null then raise exception 'Elija el producto de la lista.'; end if;
    if not v_activo then raise exception '% ya no está en el catálogo: quítelo de la lista.', v_nombre; end if;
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

revoke execute on function public.fn_pd_producto_editar(uuid, text, text), public.fn_pd_producto_eliminar(uuid) from public, anon;
grant execute on function public.fn_pd_producto_editar(uuid, text, text), public.fn_pd_producto_eliminar(uuid) to authenticated;
notify pgrst, 'reload schema';

-- Resultado: funciones = 2 y todos los productos en el catálogo
select (select count(*) from pg_proc where proname in ('fn_pd_producto_editar', 'fn_pd_producto_eliminar')) as funciones,
       count(*) filter (where activo) as en_catalogo, count(*) filter (where not activo) as eliminados from public.pd_producto;
