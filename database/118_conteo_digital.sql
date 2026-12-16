-- =============================================================================
-- 118 · Conteo digital de Logística (con descuento al responsable) y almacén congelado durante el conteo
--
-- · «Iniciar conteo» (Logística): por almacén o todos los del negocio. Toma en ese momento el stock y el precio
--   de cada producto (último precio de compra; si no hay, el costo del stock) y CONGELA el almacén: mientras el
--   conteo esté abierto no se registran entradas, salidas, traspasos, compras ni anulaciones en ese almacén.
-- · Fernanda escribe la cantidad física (y una observación si hace falta); se guarda mientras escribe.
--   El sistema saca la diferencia y el descuento: faltante × precio. Los sobrantes se muestran pero no restan.
-- · «Cerrar conteo»: el stock se ajusta solo a lo contado (ajustes de entrada/salida con el N° del conteo),
--   el conteo queda cerrado con el total a descontar al responsable y el almacén se descongela.
-- · «Anular conteo»: lo descarta sin tocar el stock y descongela el almacén.
-- Usa las tablas conteo / conteo_detalle que ya existían (el KPI «Diferencia de inventario» las lee).
-- =============================================================================

alter table public.conteo add column if not exists responsable_nombre text;

-- ¿El almacén está en conteo? devuelve el N° del conteo abierto (o null). Solo los de «Iniciar conteo» (tienen
-- responsable_nombre): un conteo antiguo que hubiera quedado abierto no congela nada.
create or replace function public.fn_almacen_en_conteo(p_almacen uuid) returns text
language sql stable security definer set search_path = public as $$
  select numero from conteo
   where almacen_id = p_almacen and estado = 'abierto' and tipo = 'almacen' and responsable_nombre is not null
   order by created_at limit 1
$$;
grant execute on function public.fn_almacen_en_conteo(uuid) to authenticated;

-- Almacén congelado: nada se mueve mientras está en conteo (salvo los ajustes del propio cierre)
create or replace function public.fn_movimiento_congelado() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_nro text;
begin
  if coalesce(current_setting('app.cierre_conteo', true), '') = 'on' then return new; end if;
  -- en una actualización solo interesa la anulación
  if tg_op = 'UPDATE' and not (new.anulado and not old.anulado) then return new; end if;
  v_nro := fn_almacen_en_conteo(new.almacen_id);
  if v_nro is not null then
    raise exception 'El % está en conteo (%): no se pueden registrar movimientos hasta que Logística cierre el conteo.',
      (select nombre from almacen where id = new.almacen_id), v_nro;
  end if;
  return new;
end $$;
drop trigger if exists trg_movimiento_congelado on public.movimiento;
create trigger trg_movimiento_congelado before insert or update of anulado on public.movimiento
  for each row execute function public.fn_movimiento_congelado();

-- Iniciar: un conteo por almacén, con la foto del stock y el precio de cada producto en ese momento
create or replace function public.fn_cnt_iniciar(p_almacenes uuid[], p_responsable text) returns int
language plpgsql security definer set search_path = public as $$
declare v_a almacen%rowtype; v_id uuid; n int := 0; v_ahora timestamp := now() at time zone 'America/Lima';
begin
  if not fn_puede('conteos', 'aprobar') then raise exception 'Solo Logística inicia el conteo'; end if;
  if coalesce(array_length(p_almacenes, 1), 0) = 0 then raise exception 'Elija el almacén que va a contar'; end if;
  if nullif(btrim(coalesce(p_responsable, '')), '') is null then raise exception 'Escriba el responsable del almacén'; end if;
  for v_a in select * from almacen where id = any(p_almacenes) and activo and tipo = 'almacen' order by codigo loop
    if not fn_tiene_local(v_a.local_id) then raise exception 'No autorizado para el %', v_a.nombre; end if;
    if fn_almacen_en_conteo(v_a.id) is not null then raise exception 'El % ya está en conteo', v_a.nombre; end if;
    insert into conteo (local_id, almacen_id, tipo, fuente_stock, fecha, hora, estado, responsable_nombre)
    values (v_a.local_id, v_a.id, 'almacen', 'sistema', v_ahora::date, v_ahora::time, 'abierto', upper(btrim(p_responsable)))
    returning id into v_id;
    insert into conteo_detalle (conteo_id, producto_id, stock_sistema, costo_unitario)
    select v_id, p.id, coalesce(s.cantidad, 0),
           coalesce(
             -- el último precio de compra (en la unidad del producto): en este almacén o en el negocio
             (select d.precio_unitario from compra_detalle d join compra k on k.id = d.compra_id
               where d.producto_id = p.id and k.estado = 'recibida' and k.almacen_id = v_a.id and d.precio_unitario > 0
               order by coalesce(k.fecha_entrega, k.fecha::timestamptz) desc limit 1),
             (select d.precio_unitario from compra_detalle d join compra k on k.id = d.compra_id
               where d.producto_id = p.id and k.estado = 'recibida' and k.local_id = v_a.local_id and d.precio_unitario > 0
               order by coalesce(k.fecha_entrega, k.fecha::timestamptz) desc limit 1),
             nullif(s.costo_promedio, 0), nullif(p.costo_referencia, 0), 0)
    from producto_almacen pa
    join producto p on p.id = pa.producto_id and p.activo
    left join stock s on s.producto_id = pa.producto_id and s.almacen_id = pa.almacen_id
    where pa.almacen_id = v_a.id;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'No se encontró el almacén'; end if;
  return n;
end $$;
grant execute on function public.fn_cnt_iniciar(uuid[], text) to authenticated;

-- Guardar lo escrito: [{id, cantidad_fisica?, observacion?, precio?}] (solo cambia lo que viene)
create or replace function public.fn_cnt_guardar(p_conteo uuid, p_items jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not fn_puede('conteos', 'aprobar') then raise exception 'Solo Logística registra el conteo'; end if;
  if (select estado from conteo where id = p_conteo) is distinct from 'abierto' then raise exception 'El conteo ya no está abierto'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) i
              where coalesce(nullif(i->>'cantidad_fisica', '')::numeric, 0) < 0 or coalesce(nullif(i->>'precio', '')::numeric, 0) < 0) then
    raise exception 'Las cantidades y precios no pueden ser negativos';
  end if;
  update conteo_detalle d set
    cantidad_fisica = case when i ? 'cantidad_fisica' then nullif(i->>'cantidad_fisica', '')::numeric else d.cantidad_fisica end,
    observacion     = case when i ? 'observacion' then nullif(btrim(i->>'observacion'), '') else d.observacion end,
    costo_unitario  = case when i ? 'precio' then coalesce(nullif(i->>'precio', '')::numeric, 0) else d.costo_unitario end
  from jsonb_array_elements(p_items) i
  where d.conteo_id = p_conteo and d.id = (i->>'id')::uuid;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.fn_cnt_guardar(uuid, jsonb) to authenticated;

-- Cerrar: el stock queda como lo contado y el conteo, con su descuento
create or replace function public.fn_cnt_cerrar(p_conteo uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_c conteo%rowtype; v_pos jsonb; v_neg jsonb; v_mov_pos uuid; v_mov_neg uuid; v_falta int; v_desc numeric;
begin
  if not fn_puede('conteos', 'aprobar') then raise exception 'Solo Logística cierra el conteo'; end if;
  select * into v_c from conteo where id = p_conteo for update;
  if v_c.estado is distinct from 'abierto' then raise exception 'El conteo ya no está abierto'; end if;
  select count(*) into v_falta from conteo_detalle where conteo_id = p_conteo and cantidad_fisica is null;
  if v_falta > 0 then
    raise exception 'Faltan % productos por contar: escriba su cantidad física (0 si no hay)', v_falta;
  end if;
  perform set_config('app.cierre_conteo', 'on', true);
  select jsonb_agg(jsonb_build_object('producto_id', producto_id, 'cantidad', diferencia, 'costo_unitario', costo_unitario))
    into v_pos from conteo_detalle where conteo_id = p_conteo and diferencia > 0;
  select jsonb_agg(jsonb_build_object('producto_id', producto_id, 'cantidad', -diferencia))
    into v_neg from conteo_detalle where conteo_id = p_conteo and diferencia < 0;
  if v_pos is not null then
    v_mov_pos := fn_registrar_movimiento('ajuste_positivo', v_c.almacen_id, v_pos, now(), null, v_c.numero,
                   'Ajuste por conteo ' || v_c.numero || ' (sobrantes)', null, 'conteo', p_conteo);
  end if;
  if v_neg is not null then
    v_mov_neg := fn_registrar_movimiento('ajuste_negativo', v_c.almacen_id, v_neg, now(), null, v_c.numero,
                   'Ajuste por conteo ' || v_c.numero || ' (faltantes)', null, 'conteo', p_conteo);
  end if;
  update conteo set estado = 'cerrado', cerrado_at = now(), ajuste_movimiento_id = coalesce(v_mov_neg, v_mov_pos) where id = p_conteo;
  perform set_config('app.cierre_conteo', '', true);
  select round(coalesce(sum(-diferencia * costo_unitario), 0), 2) into v_desc from conteo_detalle where conteo_id = p_conteo and diferencia < 0;
  return jsonb_build_object('numero', v_c.numero, 'descuento', v_desc);
end $$;
grant execute on function public.fn_cnt_cerrar(uuid) to authenticated;

-- Anular: se descarta sin tocar el stock (el almacén se descongela)
create or replace function public.fn_cnt_anular(p_conteo uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not fn_puede('conteos', 'aprobar') then raise exception 'Solo Logística anula el conteo'; end if;
  update conteo set estado = 'anulado' where id = p_conteo and estado = 'abierto';
  if not found then raise exception 'El conteo ya no está abierto'; end if;
end $$;
grant execute on function public.fn_cnt_anular(uuid) to authenticated;

-- Historial: cada conteo con lo contado, los sobrantes y el descuento (faltantes × precio)
create or replace view public.v_conteo_logistica with (security_invoker = true) as
select c.id, c.numero, c.local_id, c.almacen_id, a.nombre as almacen, c.fecha, c.hora, c.estado, c.responsable_nombre,
       c.created_at, c.cerrado_at,
       count(d.id) as productos,
       count(d.cantidad_fisica) as contados,
       count(*) filter (where d.diferencia <> 0) as con_diferencia,
       round(coalesce(sum(-d.diferencia * d.costo_unitario) filter (where d.diferencia < 0), 0), 2) as descuento,
       round(coalesce(sum(d.diferencia * d.costo_unitario) filter (where d.diferencia > 0), 0), 2) as sobrante
from public.conteo c
join public.almacen a on a.id = c.almacen_id
left join public.conteo_detalle d on d.conteo_id = c.id
where c.tipo = 'almacen' and c.responsable_nombre is not null
group by c.id, a.nombre;
grant select on public.v_conteo_logistica to authenticated;

notify pgrst, 'reload schema';

-- Verificación: ningún almacén debe quedar congelado (debe salir vacío)
select a.nombre, public.fn_almacen_en_conteo(a.id) as en_conteo from public.almacen a where public.fn_almacen_en_conteo(a.id) is not null;
