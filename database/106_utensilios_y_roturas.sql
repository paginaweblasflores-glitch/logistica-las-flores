-- =============================================================================
-- 106 · Utensilios y roturas (vuelve a Logística, 2026-12-09)
--
-- Reemplaza los dos Excel de Fernanda («UTENSILIOS LAS FLORES» y «CONTROL DE DESCUENTO») por un solo módulo:
--   · cada área (Salón, Bar, Repostería, Azafate, Cocina) tiene su usuario y ve SOLO sus utensilios;
--   · el jefe hace el conteo (stock real) y registra las roturas con los involucrados; la rotura resta el stock;
--   · Fernanda (Logística) ve todas las áreas, fija el costo de cada utensilio y recibe el reporte del mes.
-- Regla del descuento: se cobra el 100 % del costo. Si alguien reconoce la rotura, paga solo él; si nadie la
-- reconoce, se divide en partes iguales entre los involucrados que marca el jefe.
-- Cierre automático: el mes queda abierto hasta el día 1 del mes siguiente (día del reporte); desde el día 2 ya
-- no se registran ni anulan roturas de ese mes. Nadie tiene que cerrarlo a mano.
--
-- MUNDO APARTE: nada de esto usa productos, almacenes, stock ni movimientos del almacén (decisión del usuario).
-- Las tablas antiguas rotura / rotura_responsable / descuento quedan como estaban (sin uso).
-- Ejecutar una vez en Supabase → SQL Editor. Es reejecutable. Después: 107 (catálogo) y 108 (usuarios).
-- =============================================================================

-- ── Rol del jefe de cada área (separado del usuario «Jefe de Area», que sigue solo para requerimientos) ──
insert into public.rol (codigo, nombre, descripcion)
values ('utensilios', 'Utensilios del área', 'Jefe de un área: utensilios, conteo y roturas de su área')
on conflict (codigo) do update set nombre = excluded.nombre, descripcion = excluded.descripcion;

insert into public.rol_permiso (rol, modulo, leer, escribir, aprobar)
values ('utensilios', 'utensilios', true, true, false)   -- «aprobar» (ver todas las áreas, fijar costos) = Logística ('*')
on conflict (rol, modulo) do update set leer = excluded.leer, escribir = excluded.escribir, aprobar = excluded.aprobar;

-- ── Tablas ────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.utensilio_area (
  id         uuid primary key default gen_random_uuid(),
  local_id   uuid not null references public.local(id),
  nombre     text not null,
  orden      smallint not null default 0,
  usuario_id uuid unique references public.usuario(id) on delete set null,   -- el usuario del área (SALON, BAR…)
  activo     boolean not null default true,
  unique (local_id, nombre)
);

create table if not exists public.utensilio (
  id             uuid primary key default gen_random_uuid(),
  area_id        uuid not null references public.utensilio_area(id),
  nombre         text not null,
  especificacion text,
  marca          text,
  ubicacion      text,
  foto           text,                                   -- ruta en el bucket «utensilios»
  costo          numeric(12,2) check (costo >= 0),       -- lo fija Fernanda; null = sin costo todavía
  stock          integer not null default 0 check (stock >= 0),
  contado_at     timestamptz,                            -- último conteo (null = nunca contado)
  activo         boolean not null default true,
  created_at     timestamptz not null default now()
);
create unique index if not exists ux_utensilio_area_nombre
  on public.utensilio (area_id, upper(nombre), coalesce(upper(especificacion), ''), coalesce(upper(marca), ''));

create table if not exists public.utensilio_colaborador (
  id      uuid primary key default gen_random_uuid(),
  area_id uuid not null references public.utensilio_area(id),
  nombre  text not null,
  activo  boolean not null default true
);
create unique index if not exists ux_utensilio_colaborador on public.utensilio_colaborador (area_id, upper(nombre));

create table if not exists public.utensilio_conteo (
  id          uuid primary key default gen_random_uuid(),
  area_id     uuid not null references public.utensilio_area(id),
  fecha       timestamptz not null default now(),
  usuario_id  uuid default auth.uid() references auth.users(id),
  observacion text
);
create index if not exists ix_utensilio_conteo_area on public.utensilio_conteo (area_id, fecha);

create table if not exists public.utensilio_conteo_detalle (
  conteo_id    uuid not null references public.utensilio_conteo(id) on delete cascade,
  utensilio_id uuid not null references public.utensilio(id),
  anterior     integer not null,
  contado      integer not null check (contado >= 0),
  primary key (conteo_id, utensilio_id)
);

create table if not exists public.utensilio_rotura (
  id           uuid primary key default gen_random_uuid(),
  area_id      uuid not null references public.utensilio_area(id),
  utensilio_id uuid not null references public.utensilio(id),
  fecha        date not null,
  cantidad     integer not null check (cantidad > 0),
  costo        numeric(12,2),                            -- costo unitario del día (si aún no tenía, se completa al fijarlo)
  total        numeric(14,2) generated always as (round(cantidad * coalesce(costo, 0), 2)) stored,
  reconocida   boolean not null default false,           -- alguien la reconoció: paga solo él
  observacion  text,
  foto         text,
  anulada      boolean not null default false,
  anulada_at   timestamptz,
  usuario_id   uuid default auth.uid() references auth.users(id),
  created_at   timestamptz not null default now()
);
create index if not exists ix_utensilio_rotura_area_fecha on public.utensilio_rotura (area_id, fecha);

create table if not exists public.utensilio_rotura_colaborador (
  rotura_id      uuid not null references public.utensilio_rotura(id) on delete cascade,
  colaborador_id uuid not null references public.utensilio_colaborador(id),
  primary key (rotura_id, colaborador_id)
);

-- ── Las 5 áreas de Las Flores (Hotel Umaru: más adelante, con sus propias áreas) ──────────────
insert into public.utensilio_area (local_id, nombre, orden)
select l.id, a.nombre, a.orden
from public.local l
cross join (values ('Salón', 1), ('Bar', 2), ('Repostería', 3), ('Azafate', 4), ('Cocina', 5)) a(nombre, orden)
where l.codigo = 'LF'
on conflict (local_id, nombre) do update set orden = excluded.orden;

-- ── Quién es quién ────────────────────────────────────────────────────────────────────────────
-- Logística (Fernanda, jefatura): ve todas las áreas y fija costos.
create or replace function public.fn_ut_es_logistica() returns boolean
language sql stable security definer set search_path = public as $$
  select public.fn_puede('utensilios', 'aprobar')
$$;

-- El área del usuario conectado (null si no es jefe de un área)
create or replace function public.fn_ut_mi_area() returns uuid
language sql stable security definer set search_path = public as $$
  select a.id from utensilio_area a join usuario u on u.id = a.usuario_id
  where a.usuario_id = auth.uid() and u.activo and a.activo
$$;

create or replace function public.fn_ut_ve_area(p_area uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.fn_ut_es_logistica() or p_area = public.fn_ut_mi_area()
$$;

-- Hoy en Lima
create or replace function public.fn_ut_hoy() returns date
language sql stable as $$ select (now() at time zone 'America/Lima')::date $$;

-- El mes de esa fecha sigue abierto: hasta el día 1 del mes siguiente inclusive (cierre automático)
create or replace function public.fn_ut_mes_abierto(p_fecha date) returns boolean
language sql stable as $$
  select p_fecha >= date_trunc('month', public.fn_ut_hoy() - 1)::date
$$;

-- ── Lectura (RLS): el jefe solo lo de su área; Logística todo. Se escribe SOLO con las funciones de abajo. ──
do $$
declare r record;
begin
  for r in select * from (values
      ('utensilio_area',  'fn_ut_ve_area(id)'),
      ('utensilio',       'fn_ut_ve_area(area_id)'),
      ('utensilio_colaborador', 'fn_ut_ve_area(area_id)'),
      ('utensilio_conteo', 'fn_ut_ve_area(area_id)'),
      ('utensilio_conteo_detalle', 'exists (select 1 from public.utensilio_conteo c where c.id = conteo_id and public.fn_ut_ve_area(c.area_id))'),
      ('utensilio_rotura', 'fn_ut_ve_area(area_id)'),
      ('utensilio_rotura_colaborador', 'exists (select 1 from public.utensilio_rotura x where x.id = rotura_id and public.fn_ut_ve_area(x.area_id))')
    ) t(tabla, regla)
  loop
    execute format('alter table public.%I enable row level security', r.tabla);
    execute format('drop policy if exists p_leer on public.%I', r.tabla);
    execute format('create policy p_leer on public.%I for select to authenticated using (%s)', r.tabla, r.regla);
    execute format('grant select on public.%I to authenticated', r.tabla);
  end loop;
end $$;

-- ── Catálogo: el jefe agrega o corrige los utensilios de su área (Logística también puede) ────
create or replace function public.fn_ut_guardar_utensilio(
  p_id uuid, p_area uuid, p_nombre text, p_especificacion text default null, p_marca text default null,
  p_ubicacion text default null, p_foto text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_area uuid := p_area; v_id uuid := p_id;
begin
  if v_id is not null then select area_id into v_area from utensilio where id = v_id; end if;
  if v_area is null or not fn_ut_ve_area(v_area) then raise exception 'Solo el jefe del área (o Logística) modifica sus utensilios.'; end if;
  if nullif(trim(p_nombre), '') is null then raise exception 'Escriba el nombre del utensilio.'; end if;
  if v_id is null then
    insert into utensilio (area_id, nombre, especificacion, marca, ubicacion, foto)
    values (v_area, upper(trim(p_nombre)), upper(nullif(trim(p_especificacion), '')), upper(nullif(trim(p_marca), '')),
            upper(nullif(trim(p_ubicacion), '')), p_foto)
    returning id into v_id;
  else
    update utensilio set nombre = upper(trim(p_nombre)), especificacion = upper(nullif(trim(p_especificacion), '')),
           marca = upper(nullif(trim(p_marca), '')), ubicacion = upper(nullif(trim(p_ubicacion), '')),
           foto = coalesce(p_foto, foto)
     where id = v_id;
  end if;
  return v_id;
exception when unique_violation then
  raise exception 'Ese utensilio ya está en la lista del área.';
end $$;

-- ── Costo: lo fija Fernanda. Rige desde ahora; las roturas de meses abiertos que no tenían costo lo toman. ──
create or replace function public.fn_ut_fijar_costo(p_utensilio uuid, p_costo numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not fn_ut_es_logistica() then raise exception 'Solo Logística fija el costo de los utensilios.'; end if;
  if p_costo is not null and p_costo < 0 then raise exception 'El costo no puede ser negativo.'; end if;
  update utensilio set costo = round(p_costo, 2) where id = p_utensilio;
  if not found then raise exception 'Utensilio no encontrado.'; end if;
  if p_costo is not null then
    update utensilio_rotura set costo = round(p_costo, 2)
     where utensilio_id = p_utensilio and costo is null and not anulada and fn_ut_mes_abierto(fecha);
  end if;
end $$;

-- ── Conteo: el jefe escribe lo que hay; eso pasa a ser el stock real ──────────────────────────
-- p_items: [{id, contado}] — solo los utensilios contados
create or replace function public.fn_ut_registrar_conteo(p_area uuid, p_items jsonb, p_observacion text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; x jsonb; v_u utensilio%rowtype; v_cont integer;
begin
  if p_area is null or p_area is distinct from fn_ut_mi_area() then raise exception 'Solo el jefe del área registra su conteo.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Escriba al menos una cantidad contada.'; end if;
  insert into utensilio_conteo (area_id, observacion) values (p_area, nullif(trim(p_observacion), '')) returning id into v_id;
  for x in select * from jsonb_array_elements(p_items) loop
    select * into v_u from utensilio where id = (x->>'id')::uuid and area_id = p_area and activo for update;
    if v_u.id is null then raise exception 'Hay un utensilio que no es de esta área.'; end if;
    v_cont := (x->>'contado')::numeric;
    if v_cont is null or v_cont < 0 or v_cont <> (x->>'contado')::numeric then
      raise exception 'Cantidad no válida para %: escriba un número entero (0 o más).', v_u.nombre;
    end if;
    insert into utensilio_conteo_detalle (conteo_id, utensilio_id, anterior, contado) values (v_id, v_u.id, v_u.stock, v_cont);
    update utensilio set stock = v_cont, contado_at = now() where id = v_u.id;
  end loop;
  return v_id;
end $$;

-- ── Rotura: resta el stock y guarda quiénes pagan ─────────────────────────────────────────────
-- p_colaboradores: nombres (los nuevos se agregan solos a la lista del área)
create or replace function public.fn_ut_registrar_rotura(
  p_utensilio uuid, p_fecha date, p_cantidad integer, p_colaboradores text[], p_reconocida boolean,
  p_observacion text default null, p_foto text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_u utensilio%rowtype; v_id uuid; v_col uuid; v_nom text; v_nombres text[];
begin
  select * into v_u from utensilio where id = p_utensilio and activo for update;
  if v_u.id is null then raise exception 'Utensilio no encontrado.'; end if;
  if v_u.area_id is distinct from fn_ut_mi_area() then raise exception 'Solo el jefe del área registra sus roturas.'; end if;
  if p_fecha is null or p_fecha > fn_ut_hoy() then raise exception 'La fecha no puede ser futura.'; end if;
  if not fn_ut_mes_abierto(p_fecha) then raise exception 'Ese mes ya está cerrado: solo se registran roturas del mes actual.'; end if;
  if p_cantidad is null or p_cantidad <= 0 then raise exception 'La cantidad debe ser mayor a cero.'; end if;
  if v_u.contado_at is null then raise exception 'Primero haga el conteo de %: sin el stock real no se puede descontar.', v_u.nombre; end if;
  if p_cantidad > v_u.stock then raise exception 'Solo hay % de % según el último conteo.', v_u.stock, v_u.nombre; end if;
  select array_agg(distinct upper(trim(n))) into v_nombres from unnest(p_colaboradores) n where nullif(trim(n), '') is not null;
  if coalesce(array_length(v_nombres, 1), 0) = 0 then raise exception 'Marque quién o quiénes estuvieron involucrados.'; end if;
  if p_reconocida and array_length(v_nombres, 1) <> 1 then raise exception 'Si alguien reconoce la rotura, marque solo a esa persona.'; end if;

  insert into utensilio_rotura (area_id, utensilio_id, fecha, cantidad, costo, reconocida, observacion, foto)
  values (v_u.area_id, v_u.id, p_fecha, p_cantidad, v_u.costo, coalesce(p_reconocida, false), nullif(trim(p_observacion), ''), p_foto)
  returning id into v_id;
  foreach v_nom in array v_nombres loop
    insert into utensilio_colaborador (area_id, nombre) values (v_u.area_id, v_nom)
    on conflict (area_id, upper(nombre)) do update set activo = true
    returning id into v_col;
    insert into utensilio_rotura_colaborador (rotura_id, colaborador_id) values (v_id, v_col);
  end loop;
  update utensilio set stock = stock - p_cantidad where id = v_u.id;
  return jsonb_build_object('id', v_id, 'nombre', v_u.nombre, 'cantidad', p_cantidad, 'queda', v_u.stock - p_cantidad);
end $$;

-- ── Anular una rotura mal registrada (solo el jefe y con el mes abierto): devuelve el stock ────
create or replace function public.fn_ut_anular_rotura(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_r utensilio_rotura%rowtype;
begin
  select * into v_r from utensilio_rotura where id = p_id for update;
  if v_r.id is null or v_r.anulada then raise exception 'Rotura no encontrada o ya anulada.'; end if;
  if v_r.area_id is distinct from fn_ut_mi_area() then raise exception 'Solo el jefe del área anula sus roturas.'; end if;
  if not fn_ut_mes_abierto(v_r.fecha) then raise exception 'Ese mes ya está cerrado.'; end if;
  update utensilio_rotura set anulada = true, anulada_at = now() where id = p_id;
  update utensilio set stock = stock + v_r.cantidad where id = v_r.utensilio_id;
end $$;

-- ── Descuento de cada persona por rotura (100 %; reconocida → uno; si no → partes iguales) ────
drop view if exists public.v_utensilio_descuento;
create view public.v_utensilio_descuento with (security_invoker = true) as
select r.id as rotura_id, r.area_id, a.nombre as area, r.fecha, to_char(r.fecha, 'YYYY-MM') as mes,
       u.nombre as utensilio, r.cantidad, r.costo, r.total, r.reconocida,
       c.id as colaborador_id, c.nombre as colaborador,
       n.n as involucrados,
       round(r.total / n.n, 2) as monto,
       not public.fn_ut_mes_abierto(r.fecha) as cerrado
from public.utensilio_rotura r
join public.utensilio_area a on a.id = r.area_id
join public.utensilio u on u.id = r.utensilio_id
join public.utensilio_rotura_colaborador rc on rc.rotura_id = r.id
join public.utensilio_colaborador c on c.id = rc.colaborador_id
join lateral (select count(*)::numeric n from public.utensilio_rotura_colaborador x where x.rotura_id = r.id) n on true
where not r.anulada;
grant select on public.v_utensilio_descuento to authenticated;

grant execute on function public.fn_ut_es_logistica(), public.fn_ut_mi_area(), public.fn_ut_ve_area(uuid),
  public.fn_ut_hoy(), public.fn_ut_mes_abierto(date),
  public.fn_ut_guardar_utensilio(uuid, uuid, text, text, text, text, text), public.fn_ut_fijar_costo(uuid, numeric),
  public.fn_ut_registrar_conteo(uuid, jsonb, text),
  public.fn_ut_registrar_rotura(uuid, date, integer, text[], boolean, text, text), public.fn_ut_anular_rotura(uuid)
  to authenticated;

-- ── Fotos (catálogo y roturas): bucket público de solo lectura; sube el jefe del área o Logística ──
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('utensilios', 'utensilios', true, 2097152, array['image/png','image/jpeg','image/webp'])
    on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
                                   allowed_mime_types = excluded.allowed_mime_types;
    execute 'drop policy if exists "utensilios_leer" on storage.objects';
    execute $p$create policy "utensilios_leer" on storage.objects for select to authenticated
               using (bucket_id = 'utensilios')$p$;
    execute 'drop policy if exists "utensilios_escribir" on storage.objects';
    execute $p$create policy "utensilios_escribir" on storage.objects for insert to authenticated
               with check (bucket_id = 'utensilios' and (select public.fn_puede('utensilios', 'escribir')))$p$;
  end if;
end $$;

notify pgrst, 'reload schema';

-- Verificación: 5 áreas de Las Flores
select a.orden, a.nombre, (select count(*) from public.utensilio u where u.area_id = a.id) as utensilios
from public.utensilio_area a order by a.orden;
