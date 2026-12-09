-- =============================================================================
-- 105 · VENTA INTERNA (salida por venta)
--
-- Nuevo tipo de salida en los dos negocios: «Venta interna». En lugar del área y de quien recibe se escribe el
-- CLIENTE (persona o empresa; queda para elegirlo la próxima vez) y, en cada producto, el PRECIO TOTAL de esa
-- línea (7 cajas → S/ 490). Descuenta el stock como cualquier salida; el ticket sale con los precios y el total.
-- También con productos de varios almacenes (un solo ticket).
-- Ejecutar una vez en Supabase → SQL Editor (proyecto de logística). Es reejecutable.
-- =============================================================================

-- el precio total cobrado por la línea (solo en las ventas; el costo del stock sigue en costo_unitario)
alter table public.movimiento_detalle add column if not exists precio_venta numeric(14,2) check (precio_venta is null or precio_venta >= 0);

-- 1) registrar las líneas con su precio de venta
create or replace function public.fn_registrar_movimiento(
  p_tipo text, p_almacen uuid, p_lineas jsonb, p_fecha timestamptz default now(),
  p_motivo uuid default null, p_documento text default null, p_observacion text default null,
  p_personal uuid default null, p_ref_tipo text default 'manual', p_ref_id uuid default null
) returns uuid
language plpgsql as $$
declare v_id uuid; l jsonb;
begin
  if jsonb_array_length(coalesce(p_lineas, '[]')) = 0 then
    raise exception 'El movimiento no tiene líneas';
  end if;
  insert into movimiento(fecha, tipo, almacen_id, motivo_id, documento, observacion, personal_id, referencia_tipo, referencia_id)
  values (p_fecha, p_tipo, p_almacen, p_motivo, p_documento, p_observacion, p_personal, p_ref_tipo, p_ref_id)
  returning id into v_id;
  for l in select * from jsonb_array_elements(p_lineas) loop
    insert into movimiento_detalle(movimiento_id, producto_id, cantidad, costo_unitario, lote_id,
                                   fecha_vencimiento, peso_kg, observacion, precio_venta)
    values (v_id, (l->>'producto_id')::uuid, (l->>'cantidad')::numeric,
            nullif(l->>'costo_unitario','')::numeric, nullif(l->>'lote_id','')::uuid,
            nullif(l->>'fecha_vencimiento','')::date, nullif(l->>'peso_kg','')::numeric, l->>'observacion',
            case when p_tipo = 'salida_venta' then nullif(l->>'precio_venta','')::numeric end);
  end loop;
  return v_id;
end $$;

-- 2) la salida del almacén acepta la venta interna (con su cliente y sus precios)
create or replace function public.fn_registrar_entrada_salida(
  p_tipo text, p_almacen uuid, p_lineas jsonb, p_fecha timestamptz default now(),
  p_area text default null, p_recibe text default null, p_observacion text default null, p_documento text default null,
  p_motivo text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_local uuid; v_signo smallint; v_area uuid; v_id uuid; v_nro text; l jsonb; v_motivo uuid;
        v_mot_txt text := nullif(btrim(regexp_replace(coalesce(p_motivo, ''), '\s+', ' ', 'g')), '');
        v_area_txt text := nullif(btrim(regexp_replace(coalesce(p_area, ''), '\s+', ' ', 'g')), '');
        v_recibe text := nullif(upper(btrim(coalesce(p_recibe, ''))), '');
begin
  select local_id into v_local from almacen where id = p_almacen;
  if v_local is null then raise exception 'Almacén no válido'; end if;
  if not fn_es_almacen() or not fn_tiene_local(v_local) then
    raise exception 'Solo el responsable del almacén registra sus entradas y salidas';
  end if;
  select signo into v_signo from tipo_movimiento where codigo = p_tipo
    and codigo in ('entrada_devolucion', 'ajuste_positivo', 'salida_consumo', 'salida_venta', 'merma', 'devolucion_proveedor', 'ajuste_negativo');
  if v_signo is null then raise exception 'Tipo de movimiento no válido'; end if;
  if p_tipo in ('salida_consumo', 'entrada_devolucion') and v_area_txt is null then
    raise exception 'Indique el área';
  end if;
  if p_tipo = 'salida_consumo' and v_recibe is null then
    raise exception 'Indique quién retira los productos';
  end if;
  -- venta interna: a quién se vende (persona o empresa) y el precio total de cada producto
  if p_tipo = 'salida_venta' then
    if v_recibe is null then raise exception 'Indique el cliente (persona o empresa)'; end if;
    if exists (select 1 from jsonb_array_elements(p_lineas) x where coalesce(nullif(x->>'precio_venta', '')::numeric, 0) <= 0) then
      raise exception 'Escriba el precio total de cada producto vendido';
    end if;
  end if;
  -- la fecha de vencimiento es opcional (los productos que no vencen la dejan vacía); cada entrada crea su lote (FIFO)
  -- área: se elige de la lista o se escribe una nueva (queda para la próxima vez)
  if v_area_txt is not null then
    select id into v_area from area
     where (local_id = v_local or local_id is null) and lower(nombre) = lower(v_area_txt)
     order by local_id nulls last limit 1;
    if v_area is null then
      insert into area (local_id, nombre) values (v_local, initcap(v_area_txt)) returning id into v_area;
    end if;
  end if;
  -- tipo escrito por el almacén («Donación», «Evento»…): queda como motivo y aparece en la lista la próxima vez
  if v_mot_txt is not null then
    select id into v_motivo from motivo
     where codigo like case when v_signo > 0 then 'TIPO-E-%' else 'TIPO-S-%' end and fn_normalizar(nombre) = fn_normalizar(v_mot_txt)
     limit 1;
    if v_motivo is null then
      insert into motivo (codigo, nombre, aplica_a)
      values ((case when v_signo > 0 then 'TIPO-E-' else 'TIPO-S-' end) || fn_siguiente_numero('TIPO_MOV'),
              upper(left(v_mot_txt, 1)) || substr(v_mot_txt, 2), case when v_signo > 0 then 'entrada' else 'salida' end)
      returning id into v_motivo;
    end if;
  end if;
  v_id := fn_registrar_movimiento(p_tipo, p_almacen, p_lineas, coalesce(p_fecha, now()), v_motivo,
                                  nullif(btrim(coalesce(p_documento, '')), ''), nullif(btrim(coalesce(p_observacion, '')), ''));
  update movimiento set area_id = v_area, recibe = v_recibe where id = v_id returning nro into v_nro;
  return jsonb_build_object('id', v_id, 'nro', v_nro);
end $$;
grant execute on function public.fn_registrar_entrada_salida(text, uuid, jsonb, timestamptz, text, text, text, text, text) to authenticated;

-- 3) varios almacenes: también para la venta interna (una venta por almacén, un solo ticket)
drop function if exists public.fn_salida_varios_almacenes(jsonb, timestamptz, text, text, text);
create or replace function public.fn_salida_varios_almacenes(
  p_lineas jsonb, p_fecha timestamptz default now(), p_area text default null, p_recibe text default null, p_observacion text default null,
  p_tipo text default 'salida_consumo')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_grupo uuid := gen_random_uuid(); v_alm uuid; r jsonb; v_res jsonb := '[]'::jsonb;
begin
  if p_tipo not in ('salida_consumo', 'salida_venta') then raise exception 'Tipo de salida no válido'; end if;
  if jsonb_array_length(coalesce(p_lineas, '[]')) = 0 then raise exception 'Agregue al menos un producto con cantidad mayor a cero'; end if;
  -- todos los almacenes deben ser del mismo negocio
  if (select count(distinct a.local_id) from almacen a
       where a.id in (select (l->>'almacen_id')::uuid from jsonb_array_elements(p_lineas) l)) <> 1 then
    raise exception 'Los productos deben ser de almacenes del mismo negocio';
  end if;
  for v_alm in select distinct (l->>'almacen_id')::uuid from jsonb_array_elements(p_lineas) l order by 1 loop
    -- la misma salida de siempre (valida permisos, stock y FEFO en cada almacén)
    r := fn_registrar_entrada_salida(p_tipo, v_alm,
           (select jsonb_agg(l - 'almacen_id') from jsonb_array_elements(p_lineas) l where (l->>'almacen_id')::uuid = v_alm),
           p_fecha, p_area, p_recibe, p_observacion, null, null);
    update movimiento set grupo_id = v_grupo where id = (r->>'id')::uuid;
    v_res := v_res || jsonb_build_array(r || jsonb_build_object('almacen_id', v_alm));
  end loop;
  return jsonb_build_object('grupo', v_grupo, 'salidas', v_res);
end $$;
grant execute on function public.fn_salida_varios_almacenes(jsonb, timestamptz, text, text, text, text) to authenticated;

-- 4) los clientes de ventas anteriores (para elegirlos de la lista)
create or replace view public.v_cliente_venta with (security_invoker = true) as
select distinct m.local_id, m.recibe as nombre
from movimiento m
where m.tipo = 'salida_venta' and not m.anulado and m.recibe is not null;
grant select on public.v_cliente_venta to authenticated;

notify pgrst, 'reload schema';
