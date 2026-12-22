-- =============================================================================
-- 140 · Pedidos de verduras y frutas (reemplaza el cuaderno de Producción y la ronda por WhatsApp)
--  · Cada área pide desde su usuario. Hay UN pedido abierto; Compras lo cierra al salir a comprar y se abre el siguiente.
--  · Compras ve la lista SUMADA de todas las áreas y pone un precio por producto. Producción pesa el total que llegó,
--    lo reparte por área y da su conformidad. Total = lo que llegó × precio.
--  · Los productos son una sola lista para todos: las áreas agregan, nadie los cambia ni borra (así siempre se suman).
--  · Mundo aparte: no toca productos, stock ni requerimientos del almacén.
--  · Las tablas no se leen directo: cada pantalla usa su función, que entrega a cada usuario solo lo que le toca.
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar. Después: 140b (usuarios Compras y Comedor).
-- =============================================================================

-- roles propios y SIN permisos en el resto del sistema (el rol «compras» antiguo puede leer todo: no se usa)
insert into public.rol (codigo, nombre, descripcion) values
  ('compras_verduras', 'Compras', 'Compra de verduras y frutas: lista sumada, precios y observaciones'),
  ('pedidos_area', 'Pedidos del área', 'Área que solo hace pedidos de verduras y frutas (Comedor)')
on conflict (codigo) do update set nombre = excluded.nombre, descripcion = excluded.descripcion;

-- ── Tablas ────────────────────────────────────────────────────────────────────
create table if not exists public.pd_area (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  orden smallint not null default 0,
  usuario_id uuid unique references public.usuario(id) on delete set null
);

-- nombre sin tildes, mayúsculas ni plurales: «Papas» y «PAPA» son el mismo producto
create or replace function public.fn_pd_clave(p text) returns text
language sql immutable set search_path = public as $$
  select string_agg(regexp_replace(regexp_replace(w, '(...)s$', '\1'), '(..[lnr])e$', '\1'), ' ' order by n)
    from unnest(string_to_array(regexp_replace(btrim(fn_normalizar(p)), '\s+', ' ', 'g'), ' ')) with ordinality x(w, n)
$$;

create table if not exists public.pd_producto (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (btrim(nombre) <> ''),
  clave text not null unique,
  unidad text not null,
  creado_por uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.pd_habitual (      -- lo que suele pedir cada área y en qué unidad
  area_id uuid not null references public.pd_area(id) on delete cascade,
  producto_id uuid not null references public.pd_producto(id) on delete cascade,
  unidad text not null,
  primary key (area_id, producto_id)
);

create table if not exists public.pd_pedido (
  id uuid primary key default gen_random_uuid(),
  numero integer generated always as identity unique,
  estado text not null default 'abierto' check (estado in ('abierto', 'cerrado', 'conforme')),
  fecha date,                       -- día de la compra (se pone al cerrar)
  cerrado_at timestamptz, cerrado_por uuid,
  conforme_at timestamptz, conforme_por uuid,
  created_at timestamptz not null default now(),
  check ((estado = 'abierto') = (fecha is null))
);
create unique index if not exists ux_pd_pedido_abierto on public.pd_pedido (estado) where estado = 'abierto';
create index if not exists ix_pd_pedido_fecha on public.pd_pedido (fecha);

create table if not exists public.pd_linea (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pd_pedido(id),
  area_id uuid not null references public.pd_area(id),
  producto_id uuid not null references public.pd_producto(id),
  cantidad numeric(12,3) not null check (cantidad > 0 and cantidad < 100000),
  unidad text not null check (unidad in ('KG', 'Unidad', 'Atado', 'Pack', 'Saco', 'Caja', 'Pote', 'Bolsa', 'Soles')),
  created_at timestamptz not null default now(),
  unique (pedido_id, area_id, producto_id, unidad)
);
create index if not exists ix_pd_linea_area on public.pd_linea (area_id, pedido_id);

create table if not exists public.pd_item (           -- la lista sumada, desde que se cierra el pedido
  pedido_id uuid not null references public.pd_pedido(id),
  producto_id uuid not null references public.pd_producto(id),
  unidad text not null,                               -- en la que se pidió
  ingreso numeric(12,3) check (ingreso >= 0 and ingreso < 100000),            -- lo que llegó (0 = no llegó)
  ingreso_unidad text check (ingreso_unidad in ('KG', 'Unidad', 'Atado', 'Pack', 'Saco', 'Caja', 'Pote', 'Bolsa', 'Soles')),
  precio numeric(12,2) check (precio >= 0 and precio < 1000000),
  precio_unidad text check (precio_unidad in ('KG', 'Unidad', 'Atado', 'Pack', 'Saco', 'Caja', 'Pote', 'Bolsa', 'Soles')),
  observacion text,
  -- solo se multiplica si el precio y lo que llegó están en la misma unidad (1 saco pedido puede llegar como 74 KG)
  total numeric(14,2) generated always as (case when ingreso = 0 then 0 when ingreso_unidad = 'Soles' then round(ingreso, 2)
    when ingreso_unidad = precio_unidad then round(ingreso * precio, 2) end) stored,
  primary key (pedido_id, producto_id, unidad)
);

do $$ declare t text; begin
  foreach t in array array['pd_area', 'pd_producto', 'pd_habitual', 'pd_pedido', 'pd_linea', 'pd_item'] loop
    execute format('alter table public.%I enable row level security', t);      -- sin políticas: solo por las funciones
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ── Áreas (con el mismo usuario de utensilios) y pedido abierto ───────────────
insert into public.pd_area (nombre, orden, usuario_id)
select a.nombre, a.orden, a.usuario_id from public.utensilio_area a join public.local l on l.id = a.local_id where l.codigo = 'LF'
on conflict (nombre) do update set orden = excluded.orden, usuario_id = coalesce(excluded.usuario_id, pd_area.usuario_id);
insert into public.pd_area (nombre, orden) values ('Comedor', 6) on conflict (nombre) do nothing;
insert into public.pd_pedido (estado) select 'abierto' where not exists (select 1 from public.pd_pedido where estado = 'abierto');

-- ── Quién es quién ────────────────────────────────────────────────────────────
create or replace function public.fn_pd_papel() returns text
language sql stable security definer set search_path = public as $$
  select case when u.rol = 'compras_verduras' then 'compras' when u.rol = 'produccion' then 'produccion' when u.rol = 'contabilidad' then 'contabilidad'
              when u.rol in ('admin', 'logistica', 'consulta') then 'logistica'
              when u.rol in ('utensilios', 'pedidos_area') and exists (select 1 from pd_area a where a.usuario_id = u.id) then 'area' end
    from usuario u where u.id = auth.uid() and u.activo
$$;
create or replace function public.fn_pd_exigir(variadic p_papeles text[]) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(fn_pd_papel() = any (p_papeles), false) then raise exception 'No tiene permisos para realizar esta acción.'; end if;
end $$;
create or replace function public.fn_pd_mi_area() returns uuid
language sql stable security definer set search_path = public as $$ select id from pd_area where usuario_id = auth.uid() $$;

-- los gramos se guardan en kilos, para que se sumen con los kilos de las demás áreas
create or replace function public.fn_pd_unidad(p_unidad text) returns text language sql immutable as $$ select case when p_unidad = 'G' then 'KG' else p_unidad end $$;
create or replace function public.fn_pd_cantidad(p numeric, p_unidad text) returns numeric language sql immutable as $$ select round(case when p_unidad = 'G' then p / 1000 else p end, 3) $$;

-- ── Áreas ─────────────────────────────────────────────────────────────────────
create or replace function public.fn_pd_area() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_area uuid := fn_pd_mi_area();
begin
  perform fn_pd_exigir('area');
  return jsonb_build_object(
    'area', (select nombre from pd_area where id = v_area),
    'productos', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'unidad', coalesce(h.unidad, p.unidad), 'mio', h.area_id is not null) order by p.nombre), '[]')
                    from pd_producto p left join pd_habitual h on h.producto_id = p.id and h.area_id = v_area),
    'lineas', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'producto_id', l.producto_id, 'nombre', p.nombre, 'cantidad', l.cantidad, 'unidad', l.unidad) order by l.created_at), '[]')
                 from pd_linea l join pd_producto p on p.id = l.producto_id join pd_pedido d on d.id = l.pedido_id and d.estado = 'abierto' where l.area_id = v_area),
    'anteriores', (select coalesce(jsonb_agg(x.j order by x.fecha desc, x.numero desc), '[]') from (
        select d.fecha, d.numero, jsonb_build_object('id', d.id, 'fecha', d.fecha, 'lineas',
                 jsonb_agg(jsonb_build_object('nombre', p.nombre, 'cantidad', l.cantidad, 'unidad', l.unidad) order by l.created_at)) j
          from pd_pedido d join pd_linea l on l.pedido_id = d.id and l.area_id = v_area join pd_producto p on p.id = l.producto_id
         where d.estado <> 'abierto' group by d.id order by d.fecha desc, d.numero desc limit 10) x));
end $$;

create or replace function public.fn_pd_pedir(p_producto uuid, p_cantidad numeric, p_unidad text) returns void
language plpgsql security definer set search_path = public as $$
declare v_area uuid := fn_pd_mi_area(); v_pedido uuid; v_u text := fn_pd_unidad(p_unidad);
begin
  perform fn_pd_exigir('area');
  if p_cantidad is null or fn_pd_cantidad(p_cantidad, p_unidad) <= 0 then raise exception 'Escriba una cantidad mayor a 0.'; end if;
  if not exists (select 1 from pd_producto where id = p_producto) then raise exception 'Elija el producto.'; end if;
  -- si Compras cierra el pedido en este mismo momento, se espera y se usa el siguiente
  for i in 1..3 loop
    select id into v_pedido from pd_pedido where estado = 'abierto' for share;
    exit when v_pedido is not null;
  end loop;
  if v_pedido is null then raise exception 'Vuelva a intentar.'; end if;
  insert into pd_linea (pedido_id, area_id, producto_id, cantidad, unidad)
  values (v_pedido, v_area, p_producto, fn_pd_cantidad(p_cantidad, p_unidad), v_u) on conflict do nothing;
  if not found then raise exception 'Ese producto ya está en su pedido: cambie ahí la cantidad.'; end if;
  insert into pd_habitual (area_id, producto_id, unidad) values (v_area, p_producto, p_unidad)
  on conflict (area_id, producto_id) do update set unidad = excluded.unidad;
end $$;

-- cambia la cantidad (o quita el producto, con cantidad nula) mientras el pedido sigue abierto
create or replace function public.fn_pd_cambiar(p_linea uuid, p_cantidad numeric, p_unidad text) returns void
language plpgsql security definer set search_path = public as $$
declare v_linea uuid;
begin
  perform fn_pd_exigir('area');
  select l.id into v_linea from pd_linea l where l.id = p_linea and l.area_id = fn_pd_mi_area();
  if v_linea is null then raise exception 'Ese producto ya no está en su pedido.'; end if;
  perform 1 from pd_pedido d join pd_linea l on l.pedido_id = d.id where l.id = v_linea and d.estado = 'abierto' for share of d;
  if not found then raise exception 'Compras ya cerró ese pedido. Agréguelo en el siguiente.'; end if;
  if p_cantidad is null then delete from pd_linea where id = v_linea; return; end if;
  if fn_pd_cantidad(p_cantidad, p_unidad) <= 0 then raise exception 'Escriba una cantidad mayor a 0.'; end if;
  update pd_linea set cantidad = fn_pd_cantidad(p_cantidad, p_unidad) where id = v_linea and unidad = fn_pd_unidad(p_unidad);
  if not found then raise exception 'La unidad no se cambia: quite el producto y agréguelo de nuevo.'; end if;
end $$;

-- agrega un producto para TODAS las áreas; si ya existe (tildes, mayúsculas, plural), devuelve ese
create or replace function public.fn_pd_producto(p_nombre text, p_unidad text default 'KG') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_n text := upper(regexp_replace(btrim(coalesce(p_nombre, '')), '\s+', ' ', 'g')); v pd_producto;
begin
  perform fn_pd_exigir('area');
  if length(v_n) < 3 then raise exception 'Escriba el nombre del producto.'; end if;
  if length(v_n) > 60 then raise exception 'El nombre es muy largo (máximo 60 letras).'; end if;
  if v_n ~ '\d' or fn_normalizar(v_n) ~ '\m(kilos?|kg|kgs|gramos?|grs?|atados?|sacos?|cajas?|unidad|unidades|und|packs?|potes?|bolsas?|soles)\M' then
    raise exception 'Escriba solo el nombre del producto: la cantidad y la unidad van en su propio campo.';
  end if;
  insert into pd_producto (nombre, clave, unidad) values (v_n, fn_pd_clave(v_n), p_unidad) on conflict (clave) do nothing returning * into v;
  if v.id is null then select * into v from pd_producto where clave = fn_pd_clave(v_n); end if;
  return jsonb_build_object('id', v.id, 'nombre', v.nombre);
end $$;

-- ── Compras, Producción y Logística ───────────────────────────────────────────
-- sin p_id: el primero que falta terminar (cerrado y sin conformidad); si no hay, el abierto
create or replace function public.fn_pd_pedido(p_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_papel text := fn_pd_papel(); v pd_pedido;
begin
  perform fn_pd_exigir('compras', 'produccion', 'logistica');
  if p_id is not null then select * into v from pd_pedido where id = p_id; end if;
  if v.id is null then select * into v from pd_pedido where estado <> 'conforme' order by estado = 'abierto', fecha, numero limit 1; end if;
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

create or replace function public.fn_pd_cerrar(p_pedido uuid, p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare v_hoy date := (now() at time zone 'America/Lima')::date;
begin
  perform fn_pd_exigir('compras');
  if p_fecha is null or p_fecha not between v_hoy - 7 and v_hoy + 7 then raise exception 'Revise el día de la compra.'; end if;
  perform 1 from pd_pedido where id = p_pedido and estado = 'abierto' for update;
  if not found then raise exception 'Ese pedido ya estaba cerrado.'; end if;
  insert into pd_item (pedido_id, producto_id, unidad) select distinct pedido_id, producto_id, unidad from pd_linea where pedido_id = p_pedido;
  if not found then raise exception 'Todavía nadie ha pedido nada.'; end if;
  update pd_pedido set estado = 'cerrado', fecha = p_fecha, cerrado_at = now(), cerrado_por = auth.uid() where id = p_pedido;
  insert into pd_pedido (estado) values ('abierto');
end $$;

create or replace function public.fn_pd_precio(p_pedido uuid, p_producto uuid, p_unidad text, p_precio numeric, p_precio_unidad text, p_observacion text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform fn_pd_exigir('compras');
  update pd_item set precio = p_precio, precio_unidad = case when p_precio is null then null else p_precio_unidad end, observacion = nullif(btrim(p_observacion), '')
   where pedido_id = p_pedido and producto_id = p_producto and unidad = p_unidad;
  if not found then raise exception 'Ese producto no está en un pedido cerrado.'; end if;
end $$;

create or replace function public.fn_pd_ingreso(p_pedido uuid, p_producto uuid, p_unidad text, p_ingreso numeric, p_ingreso_unidad text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform fn_pd_exigir('produccion');
  perform 1 from pd_pedido where id = p_pedido and estado = 'cerrado' for share;
  if not found then raise exception 'Ese pedido no está por verificar.'; end if;
  if p_ingreso is null then raise exception 'Escriba cuánto llegó.'; end if;
  update pd_item set ingreso = fn_pd_cantidad(p_ingreso, p_ingreso_unidad), ingreso_unidad = fn_pd_unidad(p_ingreso_unidad)
   where pedido_id = p_pedido and producto_id = p_producto and unidad = p_unidad;
  if not found then raise exception 'Ese producto no está en el pedido.'; end if;
end $$;

create or replace function public.fn_pd_conforme(p_pedido uuid) returns void
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform fn_pd_exigir('produccion');
  perform 1 from pd_pedido where id = p_pedido and estado = 'cerrado' for update;
  if not found then raise exception 'Ese pedido no está por verificar.'; end if;
  select count(*) into n from pd_item where pedido_id = p_pedido and ingreso is null;
  if n > 0 then raise exception 'Falta verificar % producto(s).', n; end if;
  update pd_pedido set estado = 'conforme', conforme_at = now(), conforme_por = auth.uid() where id = p_pedido;
end $$;

-- ── Contabilidad: solo el total de cada día ───────────────────────────────────
create or replace function public.fn_pd_totales(p_desde date, p_hasta date) returns table (fecha date, total numeric, terminado boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform fn_pd_exigir('contabilidad', 'logistica');
  return query select d.fecha, coalesce(sum(i.total), 0), bool_and(d.estado = 'conforme')
    from pd_pedido d join pd_item i on i.pedido_id = d.id where d.fecha between p_desde and p_hasta group by d.fecha order by d.fecha desc;
end $$;

-- ── Logística: qué se pide más y en qué se gasta ──────────────────────────────
create or replace function public.fn_pd_resumen(p_desde date, p_hasta date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform fn_pd_exigir('logistica');
  return (with l as (
      select l.*, a.nombre area, p.nombre producto, d.fecha, i.total * l.cantidad / sum(l.cantidad) over (partition by l.pedido_id, l.producto_id, l.unidad) gasto
        from pd_linea l join pd_pedido d on d.id = l.pedido_id and d.fecha between p_desde and p_hasta
        join pd_area a on a.id = l.area_id join pd_producto p on p.id = l.producto_id
        join pd_item i on i.pedido_id = l.pedido_id and i.producto_id = l.producto_id and i.unidad = l.unidad)
    select jsonb_build_object(
      'productos', (select coalesce(jsonb_agg(x order by x.veces desc, x.nombre), '[]') from (
          select g.producto nombre, sum(g.veces) veces, coalesce(sum(g.gasto), 0) gasto, jsonb_agg(jsonb_build_object('cantidad', g.cantidad, 'unidad', g.unidad) order by g.cantidad desc) cantidades
            from (select producto, unidad, count(*) veces, sum(cantidad) cantidad, sum(gasto) gasto from l group by 1, 2) g group by g.producto) x),
      'areas', (select coalesce(jsonb_agg(x order by x.gasto desc), '[]') from (select area nombre, count(*) veces, coalesce(sum(gasto), 0) gasto from l group by area) x),
      'dias', (select coalesce(jsonb_agg(x order by x.fecha), '[]') from (select fecha, coalesce(sum(gasto), 0) gasto from l group by fecha) x)));
end $$;

-- nadie sin sesión puede llamarlas; los auxiliares no se llaman desde la web
do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'fn\_pd\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
    if f.proname not in ('fn_pd_papel', 'fn_pd_exigir', 'fn_pd_mi_area', 'fn_pd_clave', 'fn_pd_unidad', 'fn_pd_cantidad') then
      execute format('grant execute on function %s to authenticated', f.s);
    end if;
  end loop;
end $$;

-- ── Productos: lista de las áreas (22/12/2026) y del cuaderno de Producción ───
-- S = Azafate (C. moderna) · C = Cocina (C. principal) · B = Bar (Barra) · R = Repostería
-- (en un solo bloque, sin tabla temporal: el editor de Supabase no la conserva entre un paso y otro)
do $$ declare t record; v_id uuid; begin
  for t in select * from (values
  ('FRESA', 'KG', 'RBS'), ('AGUAYMANTO', 'KG', 'R'), ('UVA', 'KG', 'R'),
  ('CHAMPIÑÓN', 'Pack', 'S'), ('ESPÁRRAGO', 'Pack', 'S'), ('HUEVO DE CODORNIZ', 'KG', 'S'), ('CAMOTE MORADO', 'KG', 'SC'), ('CAMOTE AMARILLO', 'KG', 'C'),
  ('APIO', 'Unidad', 'SC'), ('PLÁTANO VILLACO', 'Unidad', 'S'), ('CULANTRO SISA', 'Atado', 'SC'), ('CULANTRO HOJA', 'Atado', 'C'), ('CHOCLO', 'Saco', 'S'),
  ('LIMÓN VERDE', 'Saco', 'S'), ('BETERRAGA', 'Atado', 'SC'), ('ZANAHORIA', 'KG', 'SC'), ('PEREJIL', 'Atado', 'SC'), ('AJO', 'KG', 'SC'),
  ('HIERBABUENA', 'Atado', 'S'), ('CEBOLLA CHINA', 'Atado', 'S'), ('CEBOLLA BLANCA', 'KG', 'S'), ('CEBOLLA GRANDE', 'Saco', 'C'),
  ('LECHUGA HIDROPÓNICA', 'Unidad', 'SCB'), ('MANZANA CAÑA', 'KG', 'S'), ('MANZANA VERDE', 'KG', 'C'), ('MANZANA CHILENA', 'KG', 'B'),
  ('AJÍ LIMO', 'KG', 'S'), ('AJÍ AMARILLO', 'KG', 'S'), ('AJÍ CHARAPITA', 'Soles', 'B'), ('HUACATAY', 'Atado', 'S'), ('MENTA', 'Atado', 'SCB'),
  ('TOMATE CHERRY', 'Pack', 'S'), ('TOMATE', 'KG', 'SC'), ('PEPINO', 'Pack', 'SB'), ('MUÑA DE HOJA GRANDE', 'Atado', 'SB'), ('MUÑA DE AGUA', 'Atado', 'C'),
  ('CACHIPA', 'Unidad', 'S'), ('ZAPALLO', 'KG', 'C'), ('ESPINACA', 'Atado', 'SC'), ('ARVEJA', 'KG', 'SC'), ('HIERBA LUISA', 'Atado', 'CB'), ('MANZANILLA', 'Atado', 'C'),
  ('PAPA PERUANA', 'KG', 'C'), ('DURAZNO', 'Caja', 'B'), ('MANGO', 'KG', 'SB'), ('ARÁNDANO', 'KG', 'B'),
  ('SETA', 'Pack', 'S'), ('TUMBO', 'KG', 'SB'), ('PIMENTÓN', 'Unidad', 'SC'), ('ROCOTO', 'KG', 'S'), ('NARANJA', 'Unidad', 'SC'), ('KIÓN', 'KG', 'S'), ('ALBAHACA', 'Atado', 'S'),
  ('MANÍ ENTERO', 'KG', 'C'), ('HOJUELA DE QUINUA', 'KG', 'CB'), ('MIEL', 'Pote', 'C'), ('GRANADILLA', 'KG', 'CB'), ('MIXTURA', 'KG', 'C'), ('ARROCILLO', 'KG', 'C'),
  ('SACHACULANTRO', 'Soles', 'CB'), ('AGUAJE', 'Bolsa', 'CB'), ('MAÍZ MORADO', 'Saco', 'C'), ('COCONA', 'KG', 'C'), ('MEMBRILLO', 'KG', 'C')) x(nombre, unidad, areas)
  loop
    insert into public.pd_producto (nombre, clave, unidad, creado_por) values (t.nombre, public.fn_pd_clave(t.nombre), t.unidad, null) on conflict (clave) do nothing;
    select id into v_id from public.pd_producto where clave = public.fn_pd_clave(t.nombre);
    insert into public.pd_habitual (area_id, producto_id, unidad)
    select a.id, v_id, t.unidad from public.pd_area a
      join (values ('S', 'Azafate'), ('C', 'Cocina'), ('B', 'Bar'), ('R', 'Repostería')) k(letra, area) on k.area = a.nombre and position(k.letra in t.areas) > 0
    on conflict do nothing;
  end loop;
end $$;
notify pgrst, 'reload schema';

-- Resultado: 6 áreas con su usuario (Comedor lo recibe con la 140b) y sus productos habituales; 64 productos en total
select a.nombre as area, u.username as usuario, count(h.producto_id) as productos_habituales, (select count(*) from public.pd_producto) as productos_en_total
  from public.pd_area a left join public.usuario u on u.id = a.usuario_id left join public.pd_habitual h on h.area_id = a.id
 group by a.id, u.username order by a.orden;
