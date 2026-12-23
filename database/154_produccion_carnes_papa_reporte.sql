-- 154 · Panel de Producción: Venta del día, Kardex de carnes, Papa y carnes, Diagrama y Reporte.
-- Usa las tablas prod_* que ya existen (66 y 67). Agrega las funciones que hacen TODAS las sumas y restas.
-- No borra ni cambia movimientos. Se puede volver a ejecutar.

-- 1) Permiso del rol (por si se retiró cuando el panel vivía en otro sistema)
insert into public.rol_permiso (rol, modulo, leer, escribir, aprobar) values ('produccion', 'produccion', true, true, false)
on conflict (rol, modulo) do update set leer = true, escribir = true;
-- el rol del almacén tiene lectura general ('*'): Producción no es suyo
insert into public.rol_permiso (rol, modulo, leer, escribir, aprobar) values ('almacen', 'produccion', false, false, false), ('compras', 'produccion', false, false, false)
on conflict (rol, modulo) do update set leer = false, escribir = false, aprobar = false;

-- 2) Catálogo: qué va en el cuaderno de carnes y qué en el de papa (el lomo va en el kardex Y se paga por kilo: se escribe una sola vez)
alter table public.prod_producto add column if not exists cuaderno text check (cuaderno in ('carne', 'papa'));
insert into public.prod_producto (nombre, tipo, unidad, usa_sacos, orden) values
  ('CARNE CON HUESO', 'compra', 'KG', false, 207), ('PAPA TUMBAY', 'compra', 'KG', true, 107)
on conflict (local_id, upper(nombre)) do nothing;
update public.prod_producto set cuaderno = case when usa_sacos then 'papa' else 'carne' end where cuaderno is null and (tipo = 'compra' or nombre = 'LOMO');

-- 3) Un tercio y dos tercios exactos. El plato de puca (hojita) es venta: su Excel lo suma en VENTA; «Puca» en el kardex es lo que se da para el aderezo.
alter table public.prod_plato_carne alter column factor type numeric(14,8);
update public.prod_plato_carne set factor = 2.0/3 where factor = 0.6666;
update public.prod_plato_carne set factor = 1.0/3, concepto = 'venta' where concepto = 'puca';
insert into public.prod_concepto (codigo, nombre, orden) values ('perdida', 'Pérdida', 3), ('mkt', 'Marketing', 4) on conflict (codigo) do nothing;

-- 4) Los movimientos siguen sin editarse ni borrarse; solo el precio se puede completar o cambiar (no mueve el saldo)
create or replace function public.fn_prod_movimiento_inalterable() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.venta_id is null then raise exception 'Los movimientos de Producción no se borran: anúlelos con un motivo.'; end if;
    return old;
  end if;
  if old.anulado then raise exception 'Este movimiento ya está anulado.'; end if;
  if (to_jsonb(new) - 'anulado' - 'observacion' - 'precio' - 'total') is distinct from (to_jsonb(old) - 'anulado' - 'observacion' - 'precio' - 'total') then
    raise exception 'Los movimientos de Producción no se editan: anúlelo con un motivo y regístrelo de nuevo.';
  end if;
  return new;
end $$;

-- 5) Movimientos vigentes con su día de Lima y su signo: la única fuente de todos los cálculos
create or replace view public.v_prod_mov with (security_invoker = true) as
select m.id, (m.fecha at time zone 'America/Lima')::date as dia, m.tipo, m.producto_id, coalesce(m.concepto, 'ingresa') as concepto, m.proveedor_id, m.guia, m.sacos, m.kilos,
       m.cantidad, case when m.tipo = 'ingreso' then m.cantidad else -m.cantidad end as mueve, m.precio, m.total, m.hueso, m.grasa, m.merma, m.venta_id, m.observacion, m.created_at,
       p.nombre as producto, p.tipo as producto_tipo, p.unidad, p.porcion, p.cuaderno, p.orden,
       case when p.unidad = 'UND' then m.cantidad else m.kilos end as medida   -- lo que se paga: kilos o unidades
from public.prod_movimiento m join public.prod_producto p on p.id = m.producto_id
where not m.anulado;
revoke all on public.v_prod_mov from anon;
grant select on public.v_prod_mov to authenticated;

create or replace function public.fn_prod_exigir() returns void language plpgsql stable set search_path = public as $$
begin
  if not coalesce(fn_puede('produccion', 'escribir'), false) then raise exception 'Solo Producción puede registrar aquí.'; end if;
end $$;

-- fecha escrita: obligatoria y no futura
create or replace function public.fn_prod_dia(p text) returns date language plpgsql stable set search_path = public as $$
declare d date;
begin
  begin d := nullif(trim(p), '')::date; exception when others then d := null; end;
  if d is null then raise exception 'Escriba la fecha.'; end if;
  if d > (now() at time zone 'America/Lima')::date then raise exception 'La fecha no puede ser de un día que todavía no llega.'; end if;
  if d < date '2025-01-01' then raise exception 'Revise el año de la fecha: %.', to_char(d, 'DD/MM/YYYY'); end if;
  return d;
end $$;

-- 6) KARDEX DEL MES: todas las carnes de una vez, con el saldo después de cada fila --------------------------------
-- Orden del día: lo que ingresó, la venta de la hojita, las otras salidas y al final el conteo.
create or replace function public.fn_prod_kardex(p_mes date) returns jsonb language sql stable security invoker set search_path = public as $$
with r as (select date_trunc('month', p_mes)::date d, (date_trunc('month', p_mes) + interval '1 month')::date h),
carne as (select p.*, coalesce((select sum(v.mueve) from v_prod_mov v, r where v.producto_id = p.id and v.dia < r.d), 0) inicial from prod_producto p where p.tipo = 'kardex' and p.activo),
f as (
  select v.id, v.producto_id, v.dia, v.tipo, v.concepto, v.proveedor_id, v.guia, v.kilos, v.cantidad, v.mueve, v.hueso, v.grasa, v.merma, null::numeric conteo, v.observacion, v.venta_id is not null auto,
         case when v.tipo = 'ingreso' then 0 when v.venta_id is not null then 1 else 2 end paso, v.created_at
  from v_prod_mov v, r where v.dia >= r.d and v.dia < r.h and v.producto_tipo = 'kardex'
  union all
  select c.id, c.producto_id, (c.fecha at time zone 'America/Lima')::date, 'conteo', 'conteo', null, null, null, null, 0, null, null, null, c.contado, c.observacion, false, 3, c.created_at
  from prod_conteo c, r where (c.fecha at time zone 'America/Lima')::date >= r.d and (c.fecha at time zone 'America/Lima')::date < r.h),
s as (select f.*, k.inicial + sum(f.mueve) over (partition by f.producto_id order by f.dia, f.paso, f.created_at, f.id rows unbounded preceding) saldo from f join carne k on k.id = f.producto_id)
select jsonb_build_object(
  'carnes', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'porcion', porcion, 'unidad', unidad, 'hueso_grasa', hueso_grasa, 'merma', merma, 'inicial', inicial) order by orden), '[]') from carne),
  'filas', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'producto_id', s.producto_id, 'dia', s.dia, 'tipo', s.tipo, 'concepto', s.concepto, 'proveedor', pv.nombre, 'guia', s.guia, 'kilos', s.kilos,
      'cantidad', s.cantidad, 'hueso', s.hueso, 'grasa', s.grasa, 'merma', s.merma, 'conteo', s.conteo, 'observacion', s.observacion, 'auto', s.auto, 'saldo', s.saldo)
      order by s.dia, s.paso, s.created_at, s.id), '[]') from s left join prod_proveedor pv on pv.id = s.proveedor_id),
  'conceptos', (select coalesce(jsonb_agg(jsonb_build_object('codigo', codigo, 'nombre', upper(nombre)) order by orden), '[]') from prod_concepto),
  'proveedores', (select coalesce(jsonb_agg(nombre order by nombre), '[]') from prod_proveedor where activo));
$$;

-- registra una fila del kardex o corrige una (p_id). Corregir = se anula la anterior y entra la nueva en su mismo lugar: queda el rastro.
create or replace function public.fn_prod_guardar_mov(p_id uuid, p jsonb) returns uuid language plpgsql security invoker set search_path = public as $$
declare
  pr prod_producto; v_dia date; v_con text := lower(trim(coalesce(p->>'concepto', ''))); v_cant numeric; v_obs text := nullif(upper(trim(coalesce(p->>'observacion', ''))), '');
  v_kilos numeric := nullif(p->>'kilos', '')::numeric; v_h numeric := nullif(p->>'hueso', '')::numeric; v_g numeric := nullif(p->>'grasa', '')::numeric; v_m numeric := nullif(p->>'merma', '')::numeric;
  v_prov uuid; v_nom text := nullif(upper(regexp_replace(trim(coalesce(p->>'proveedor', '')), '\s+', ' ', 'g')), ''); v_guia text := nullif(upper(trim(coalesce(p->>'guia', ''))), '');
  v_precio numeric; v_creado timestamptz := clock_timestamp(); viejo prod_movimiento; v_id uuid; v_saldo numeric; t text;
begin
  perform fn_prod_exigir();
  select * into pr from prod_producto where id = (p->>'producto')::uuid and tipo = 'kardex';
  if not found then raise exception 'Elija la carne.'; end if;
  v_dia := fn_prod_dia(p->>'dia');
  if v_con = '' then raise exception 'Elija el concepto.'; end if;
  v_cant := nullif(p->>(case v_con when 'ingresa' then 'ingreso' when 'conteo' then 'conteo' else 'egreso' end), '')::numeric;

  if p_id is not null then
    select * into viejo from prod_movimiento where id = p_id for update;
    if found then
      if viejo.venta_id is not null then raise exception 'Esta salida viene de la hojita: corríjala en «Venta del día».'; end if;
      if viejo.anulado then raise exception 'Esa fila ya fue corregida o anulada. Actualice la página.'; end if;
      v_creado := viejo.created_at;
    else
      select created_at into v_creado from prod_conteo where id = p_id for update;
      if not found then raise exception 'Esa fila ya no existe. Actualice la página.'; end if;
      delete from prod_conteo where id = p_id;
    end if;
  end if;

  if v_con = 'conteo' then
    if v_cant is null or v_cant < 0 then raise exception 'Escriba lo que contó.'; end if;
    if viejo.id is not null then update prod_movimiento set anulado = true, observacion = concat_ws(' · ', observacion, 'CORREGIDO') where id = viejo.id; end if;
    select coalesce(sum(mueve), 0) into v_saldo from v_prod_mov where producto_id = pr.id and dia <= v_dia;
    insert into prod_conteo (fecha, producto_id, contado, saldo, observacion, created_at) values ((v_dia + time '23:30') at time zone 'America/Lima', pr.id, v_cant, v_saldo, v_obs, v_creado) returning id into v_id;
    return v_id;
  end if;

  if v_cant is null or v_cant <= 0 then raise exception 'Escriba cuánto %.', case v_con when 'ingresa' then 'ingresó' else 'salió' end; end if;
  if v_con <> 'ingresa' then
    if not exists (select 1 from prod_concepto where codigo = v_con) then raise exception 'Ese concepto no existe.'; end if;
    -- la venta de la hojita ya se descuenta sola: una venta escrita a mano debe decir para qué fue (si no, se restaría dos veces)
    if v_con = 'venta' and v_obs is null then raise exception 'La venta de la hojita ya se resta sola. Si fue otra venta, escriba en Observación para qué se dio.'; end if;
    v_kilos := null; v_h := null; v_g := null; v_m := null; v_nom := null; v_guia := null;
  else
    foreach t in array array['kilos', 'hueso', 'grasa', 'merma'] loop
      if nullif(p->>t, '')::numeric < 0 then raise exception 'El peso no puede ser negativo.'; end if;
    end loop;
    if v_kilos is not null and coalesce(v_h, 0) + coalesce(v_g, 0) + coalesce(v_m, 0) >= v_kilos then raise exception 'El hueso, la grasa y la merma no pueden pesar más que los % KG que llegaron.', fn_num(v_kilos); end if;
    if v_guia is not null and exists (select 1 from v_prod_mov where guia = v_guia and id is distinct from p_id and dia between v_dia - 180 and v_dia + 180) then
      raise exception 'La guía % ya está registrada.', v_guia;
    end if;
    if v_nom is not null then
      insert into prod_proveedor (nombre) values (v_nom) on conflict (local_id, upper(nombre)) do update set activo = true returning id into v_prov;
    end if;
    if pr.cuaderno is not null then v_precio := fn_prod_ultimo_precio(pr.id, v_dia); end if;
  end if;
  if viejo.id is not null then update prod_movimiento set anulado = true, observacion = concat_ws(' · ', observacion, 'CORREGIDO') where id = viejo.id; end if;
  insert into prod_movimiento (fecha, tipo, producto_id, concepto, proveedor_id, guia, kilos, cantidad, precio, total, hueso, grasa, merma, observacion, created_at)
  values ((v_dia + time '12:00') at time zone 'America/Lima', case v_con when 'ingresa' then 'ingreso' else 'salida' end, pr.id, nullif(v_con, 'ingresa'), v_prov, v_guia, v_kilos, v_cant,
          v_precio, round(v_precio * v_kilos, 2), v_h, v_g, v_m, v_obs, v_creado)
  returning id into v_id;
  return v_id;
end $$;

-- el precio del mes de ese producto; si es la primera vez del mes, el último que se pagó
create or replace function public.fn_prod_ultimo_precio(p_producto uuid, p_dia date) returns numeric language sql stable security invoker set search_path = public as $$
  select precio from v_prod_mov where producto_id = p_producto and precio > 0
  order by (date_trunc('month', dia) = date_trunc('month', p_dia)) desc, dia desc, created_at desc limit 1
$$;

create or replace function public.fn_prod_anular(p_id uuid, p_motivo text) returns void language plpgsql security invoker set search_path = public as $$
begin
  perform fn_prod_exigir();
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Escriba el motivo.'; end if;
  if exists (select 1 from prod_movimiento where id = p_id and venta_id is not null) then raise exception 'Esta salida viene de la hojita: corríjala en «Venta del día».'; end if;
  update prod_movimiento set anulado = true, observacion = concat_ws(' · ', observacion, 'ANULADO: ' || upper(trim(p_motivo))) where id = p_id and not anulado;
  if not found then
    delete from prod_conteo where id = p_id;
    if not found then raise exception 'Esa fila ya no existe. Actualice la página.'; end if;
  end if;
end $$;

-- 7) VENTA DEL DÍA: el mes completo (cada día con sus dos hojas) y lo que hace falta para ver cuánto queda ----------
create or replace function public.fn_prod_ventas(p_mes date) returns jsonb language sql stable security invoker set search_path = public as $$
with r as (select date_trunc('month', p_mes)::date d, (date_trunc('month', p_mes) + interval '1 month')::date h)
select jsonb_build_object(
  'platos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre) order by orden), '[]') from prod_plato where activo),
  'recetas', (select coalesce(jsonb_agg(jsonb_build_object('plato', plato_id, 'carne', producto_id, 'factor', factor)), '[]') from prod_plato_carne),
  'carnes', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'porcion', p.porcion,
      'inicial', coalesce((select sum(v.mueve) from v_prod_mov v, r where v.producto_id = p.id and v.dia < r.d), 0)) order by p.orden), '[]') from prod_producto p where p.tipo = 'kardex' and p.activo),
  -- lo del kardex sin la hojita, por día: lo que ingresó y lo que salió
  'otros', (select coalesce(jsonb_agg(x), '[]') from (select producto_id carne, dia, coalesce(sum(cantidad) filter (where tipo = 'ingreso'), 0) ingreso, coalesce(sum(cantidad) filter (where tipo = 'salida'), 0) salida
      from v_prod_mov, r where dia >= r.d and dia < r.h and producto_tipo = 'kardex' and venta_id is null group by 1, 2) x),
  'dias', (select coalesce(jsonb_object_agg(v.fecha, (select coalesce(jsonb_object_agg(d.plato_id, jsonb_build_array(d.hoja1, d.hoja2)), '{}') from prod_venta_detalle d where d.venta_id = v.id)), '{}')
      from prod_venta v, r where v.fecha >= r.d and v.fecha < r.h));
$$;

create or replace function public.fn_prod_guardar_venta(p_fecha date, p_lineas jsonb, p_observacion text default null) returns int
language plpgsql security invoker set search_path = public as $$
declare v_venta uuid; n int;
begin
  perform fn_prod_exigir();
  perform fn_prod_dia(p_fecha::text);
  if exists (select 1 from jsonb_array_elements(p_lineas) x where coalesce((x->>'hoja1')::numeric, 0) < 0 or coalesce((x->>'hoja2')::numeric, 0) < 0) then raise exception 'Las cantidades no pueden ser negativas.'; end if;
  insert into prod_venta (fecha, observacion) values (p_fecha, nullif(trim(p_observacion), ''))
  on conflict (local_id, fecha) do update set observacion = excluded.observacion, updated_at = now() returning id into v_venta;
  delete from prod_venta_detalle where venta_id = v_venta;
  insert into prod_venta_detalle (venta_id, plato_id, hoja1, hoja2)
  select v_venta, (x->>'plato_id')::uuid, coalesce((x->>'hoja1')::numeric, 0), coalesce((x->>'hoja2')::numeric, 0) from jsonb_array_elements(p_lineas) x
  where coalesce((x->>'hoja1')::numeric, 0) <> 0 or coalesce((x->>'hoja2')::numeric, 0) <> 0;
  -- las salidas de la hojita se rehacen: si se corrige un día, el kardex queda igual a lo nuevo
  delete from prod_movimiento where venta_id = v_venta;
  insert into prod_movimiento (fecha, tipo, producto_id, concepto, cantidad, venta_id)
  select (p_fecha + time '23:00') at time zone 'America/Lima', 'salida', pc.producto_id, 'venta', round(sum((d.hoja1 + d.hoja2) * pc.factor), 2), v_venta
  from prod_venta_detalle d join prod_plato_carne pc on pc.plato_id = d.plato_id where d.venta_id = v_venta
  group by pc.producto_id having round(sum((d.hoja1 + d.hoja2) * pc.factor), 2) <> 0;
  get diagnostics n = row_count;
  return n;
end $$;

-- 8) PAPA Y CARNES (los dos cuadernos): un mes con sus totales --------------------------------------------------------
create or replace function public.fn_prod_cuaderno(p_mes date) returns jsonb language sql stable security invoker set search_path = public as $$
with r as (select date_trunc('month', p_mes)::date d, (date_trunc('month', p_mes) + interval '1 month')::date h)
select jsonb_build_object(
  'productos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'unidad', unidad, 'cuaderno', cuaderno, 'kardex', tipo = 'kardex', 'precio', fn_prod_ultimo_precio(id, p_mes)) order by orden, nombre), '[]')
      from prod_producto where activo and cuaderno is not null),
  'filas', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'dia', v.dia, 'cuaderno', v.cuaderno, 'producto_id', v.producto_id, 'producto', v.producto, 'unidad', v.unidad, 'sacos', v.sacos, 'cantidad', v.medida,
      'precio', v.precio, 'total', v.total, 'observacion', v.observacion, 'kardex', v.producto_tipo = 'kardex') order by v.dia, v.created_at, v.id), '[]')
      from v_prod_mov v, r where v.tipo = 'ingreso' and v.cuaderno is not null and v.dia >= r.d and v.dia < r.h));
$$;

create or replace function public.fn_prod_guardar_compra(p_id uuid, p jsonb) returns uuid language plpgsql security invoker set search_path = public as $$
declare pr prod_producto; v_dia date; v_cua text := p->>'cuaderno'; v_nom text := nullif(upper(regexp_replace(trim(coalesce(p->>'producto', '')), '\s+', ' ', 'g')), '');
  v_cant numeric := nullif(p->>'cantidad', '')::numeric; v_sacos numeric := nullif(p->>'sacos', '')::numeric; v_precio numeric := nullif(p->>'precio', '')::numeric; v_creado timestamptz := clock_timestamp(); viejo prod_movimiento; v_id uuid;
begin
  perform fn_prod_exigir();
  if v_cua not in ('carne', 'papa') then raise exception 'Cuaderno no válido.'; end if;
  v_dia := fn_prod_dia(p->>'dia');
  if v_nom is null then raise exception 'Elija el producto.'; end if;
  select * into pr from prod_producto where upper(nombre) = v_nom and local_id = fn_prod_local();
  if not found then
    insert into prod_producto (nombre, tipo, unidad, usa_sacos, cuaderno, orden)
    values (v_nom, 'compra', case when v_cua = 'carne' and upper(p->>'unidad') = 'UND' then 'UND' else 'KG' end, v_cua = 'papa', v_cua, case v_cua when 'papa' then 199 else 299 end) returning * into pr;
  end if;
  if pr.tipo = 'kardex' then raise exception '% se registra en el Kardex de carnes; aquí aparece solo.', pr.nombre; end if;
  if pr.cuaderno is distinct from v_cua then raise exception '% va en el cuaderno de %.', pr.nombre, coalesce(pr.cuaderno, 'otro'); end if;
  if v_cant is null or v_cant <= 0 then raise exception 'Escriba %.', case pr.unidad when 'UND' then 'cuántas unidades llegaron' else 'cuántos kilos llegaron' end; end if;
  if v_sacos < 0 or v_precio < 0 then raise exception 'No puede ser negativo.'; end if;
  if v_cua = 'papa' and coalesce(v_sacos, 0) <= 0 then raise exception 'Escriba cuántos sacos llegaron.'; end if;
  -- carnes: un solo precio por producto en el mes (el de su liquidación); papa: el de cada compra
  if v_cua = 'carne' then v_sacos := null; v_precio := fn_prod_ultimo_precio(pr.id, v_dia); end if;
  if p_id is not null then
    select * into viejo from prod_movimiento where id = p_id for update;
    if not found or viejo.anulado then raise exception 'Esa fila ya fue corregida o anulada. Actualice la página.'; end if;
    v_creado := viejo.created_at;
    update prod_movimiento set anulado = true, observacion = concat_ws(' · ', observacion, 'CORREGIDO') where id = p_id;
  end if;
  insert into prod_movimiento (fecha, tipo, producto_id, sacos, kilos, cantidad, precio, total, observacion, created_at)
  values ((v_dia + time '12:00') at time zone 'America/Lima', 'ingreso', pr.id, v_sacos, case pr.unidad when 'KG' then v_cant end, case pr.unidad when 'UND' then v_cant end, v_precio, round(v_precio * v_cant, 2),
          nullif(upper(trim(coalesce(p->>'observacion', ''))), ''), v_creado) returning id into v_id;
  return v_id;
end $$;

-- precio del mes de una carne: vale para todo lo que llegó de ese producto en el mes
create or replace function public.fn_prod_precio_mes(p_producto uuid, p_mes date, p_precio numeric) returns int language plpgsql security invoker set search_path = public as $$
declare n int;
begin
  perform fn_prod_exigir();
  if p_precio is null or p_precio <= 0 then raise exception 'Escriba el precio.'; end if;
  if not exists (select 1 from prod_producto where id = p_producto and cuaderno = 'carne') then raise exception 'El precio de la papa se escribe en cada compra.'; end if;
  update prod_movimiento m set precio = p_precio, total = round(p_precio * v.medida, 2) from v_prod_mov v
   where v.id = m.id and m.producto_id = p_producto and m.tipo = 'ingreso' and v.dia >= date_trunc('month', p_mes)::date and v.dia < (date_trunc('month', p_mes) + interval '1 month')::date;
  get diagnostics n = row_count;
  return n;
end $$;

-- 9) REPORTE de cualquier periodo contra el anterior -----------------------------------------------------------------------
create or replace function public.fn_prod_reporte(p_desde date, p_hasta date, p_desde_ant date, p_hasta_ant date) returns jsonb language sql stable security invoker set search_path = public as $$
with k as (select * from v_prod_mov where producto_tipo = 'kardex'),
c as (select * from v_prod_mov where tipo = 'ingreso' and cuaderno is not null),
hoja as (select v.fecha, d.plato_id, d.hoja1 + d.hoja2 n from prod_venta v join prod_venta_detalle d on d.venta_id = v.id),
cont as (select x.producto_id, (x.fecha at time zone 'America/Lima')::date dia, x.contado, x.observacion, x.created_at,
           (select coalesce(sum(mueve), 0) from k where k.producto_id = x.producto_id and k.dia <= (x.fecha at time zone 'America/Lima')::date) saldo from prod_conteo x
         where (x.fecha at time zone 'America/Lima')::date between p_desde and p_hasta)
select jsonb_build_object(
  'inicio', (select min(fecha) from prod_venta),
  'carnes', (select coalesce(jsonb_agg(x order by x.orden), '[]') from (
     select p.orden, p.id, p.nombre, p.porcion, coalesce(sum(k.mueve) filter (where k.dia < p_desde), 0) inicial,
       coalesce(sum(k.mueve) filter (where k.dia <= p_hasta), 0) final,
       coalesce(sum(k.cantidad) filter (where k.tipo = 'ingreso' and k.dia between p_desde and p_hasta), 0) ingreso,
       coalesce(sum(k.cantidad) filter (where k.concepto = 'venta' and k.dia between p_desde and p_hasta), 0) venta,
       coalesce(sum(k.cantidad) filter (where k.tipo = 'salida' and k.concepto <> 'venta' and k.dia between p_desde and p_hasta), 0) otras,
       coalesce(sum(k.cantidad) filter (where k.concepto = 'venta' and k.dia between p_desde_ant and p_hasta_ant), 0) venta_ant,
       coalesce(sum(k.kilos) filter (where k.tipo = 'ingreso' and k.dia between p_desde and p_hasta), 0) kilos,
       coalesce(sum(k.cantidad) filter (where k.tipo = 'ingreso' and k.kilos > 0 and k.dia between p_desde and p_hasta), 0) con_peso,
       coalesce(sum(k.hueso) filter (where k.dia between p_desde and p_hasta), 0) hueso, coalesce(sum(k.grasa) filter (where k.dia between p_desde and p_hasta), 0) grasa,
       coalesce(sum(k.merma) filter (where k.dia between p_desde and p_hasta), 0) merma
     from prod_producto p left join k on k.producto_id = p.id where p.tipo = 'kardex' and p.activo group by p.id) x),
  'conceptos', (select coalesce(jsonb_agg(x order by x.orden, x.concepto_orden), '[]') from (select k.orden, k.producto nombre, k.porcion, cp.nombre concepto, cp.orden concepto_orden, sum(k.cantidad) cantidad, count(*) veces
     from k join prod_concepto cp on cp.codigo = k.concepto where k.tipo = 'salida' and k.dia between p_desde and p_hasta group by 1, 2, 3, 4, 5) x),
  'salidas', (select coalesce(jsonb_agg(jsonb_build_object('dia', k.dia, 'nombre', k.producto, 'concepto', cp.nombre, 'cantidad', k.cantidad, 'porcion', k.porcion, 'observacion', coalesce(k.observacion, '')) order by k.dia, k.orden, k.created_at), '[]')
     from k join prod_concepto cp on cp.codigo = k.concepto where k.tipo = 'salida' and k.venta_id is null and k.dia between p_desde and p_hasta),
  'platos', (select coalesce(jsonb_agg(x order by x.orden), '[]') from (select p.orden, p.nombre, coalesce(sum(h.n) filter (where h.fecha between p_desde and p_hasta), 0) cantidad,
       coalesce(sum(h.n) filter (where h.fecha between p_desde_ant and p_hasta_ant), 0) antes from prod_plato p left join hoja h on h.plato_id = p.id where p.activo group by p.id) x),
  'por_dia', (select coalesce(jsonb_agg(x order by x.dia, x.orden), '[]') from (select k.dia, k.orden, k.producto nombre, sum(k.cantidad) cantidad from k where k.concepto = 'venta' and k.dia between p_desde and p_hasta group by 1, 2, 3) x),
  'dias', (select count(*) from prod_venta where fecha between p_desde and p_hasta),
  'sin_hoja', (select coalesce(jsonb_agg(g::date order by g), '[]') from generate_series(p_desde, least(p_hasta, (now() at time zone 'America/Lima')::date - 1), interval '1 day') g
     where not exists (select 1 from prod_venta v where v.fecha = g::date) and g::date >= (select min(fecha) from prod_venta)),
  'proveedores', (select coalesce(jsonb_agg(x order by x.orden, x.cantidad desc, x.nombre), '[]') from (select k.orden, coalesce(pv.nombre, 'Sin proveedor') nombre, k.producto, k.porcion, count(*) entregas, sum(k.cantidad) cantidad, max(k.dia) ultima
     from k left join prod_proveedor pv on pv.id = k.proveedor_id where k.tipo = 'ingreso' and k.unidad = 'UND' and k.dia between p_desde and p_hasta group by 1, 2, 3, 4) x),
  'conteos', (select coalesce(jsonb_agg(jsonb_build_object('dia', x.dia, 'nombre', p.nombre, 'porcion', p.porcion, 'contado', x.contado, 'saldo', x.saldo, 'diferencia', x.contado - x.saldo, 'observacion', coalesce(x.observacion, '')) order by x.dia, p.orden, x.created_at), '[]')
     from cont x join prod_producto p on p.id = x.producto_id),
  'compras', (select coalesce(jsonb_agg(x order by x.cuaderno, x.orden, x.nombre), '[]') from (select c.cuaderno, c.orden, c.producto nombre, c.unidad, sum(c.sacos) sacos, sum(c.medida) cantidad, coalesce(sum(c.total), 0) total, count(*) veces,
       count(*) filter (where c.precio is null) sin_precio, round(sum(c.total) / nullif(sum(c.medida) filter (where c.precio is not null), 0), 2) precio
     from c where c.dia between p_desde and p_hasta group by 1, 2, 3, 4) x),
  'compras_ant', (select coalesce(sum(total), 0) from c where dia between p_desde_ant and p_hasta_ant),
  'meses', (select coalesce(jsonb_agg(x order by x.mes, x.orden), '[]') from (select to_char(k.dia, 'YYYY-MM') mes, k.orden, k.producto nombre, sum(k.cantidad) cantidad from k
     where k.concepto = 'venta' and k.dia >= (date_trunc('month', p_hasta) - interval '5 months')::date and k.dia <= p_hasta group by 1, 2, 3) x));
$$;

do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('fn_prod_exigir', 'fn_prod_dia', 'fn_prod_kardex', 'fn_prod_guardar_mov', 'fn_prod_ultimo_precio', 'fn_prod_anular',
      'fn_prod_ventas', 'fn_prod_guardar_venta', 'fn_prod_cuaderno', 'fn_prod_guardar_compra', 'fn_prod_precio_mes', 'fn_prod_reporte') loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
notify pgrst, 'reload schema';

-- Verificación: 10 carnes, 13 platos y 12 funciones
select (select count(*) from prod_producto where tipo = 'kardex' and activo) as carnes, (select count(*) from prod_plato where activo) as platos,
       (select count(*) from prod_producto where cuaderno is not null) as productos_de_cuaderno, (select count(*) from prod_movimiento) as movimientos,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('fn_prod_exigir', 'fn_prod_dia', 'fn_prod_kardex', 'fn_prod_guardar_mov', 'fn_prod_ultimo_precio', 'fn_prod_anular',
        'fn_prod_ventas', 'fn_prod_guardar_venta', 'fn_prod_cuaderno', 'fn_prod_guardar_compra', 'fn_prod_precio_mes', 'fn_prod_reporte')) as funciones;
