-- =============================================================================
-- 123 · Traspasos entre negocios con unidades distintas en cada ficha (p. ej. Umaru en litros, Las Flores en unidades)
--  · Antes: «No se puede pasar … a la unidad del producto elegido» y no se podía recibir.
--  · Ahora: quien recibe escribe cuántas unidades suyas entran («2 L = 2 UND») y el sistema lo recuerda para los
--    próximos traspasos de ese producto, en las dos direcciones. Si el sistema sabe convertir (kg ↔ g), no pregunta.
-- Ejecutar una vez en Supabase → SQL Editor (después de la 122). Es reejecutable. No cambia stock ni fichas.
-- =============================================================================

-- la última equivalencia con la que se recibió ese producto entre los dos negocios
create or replace function public.fn_factor_recordado(p_de uuid, p_a uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select case when d.producto_id = p_de then d.factor else round(1 / d.factor, 6) end
    from traslado_detalle d join traslado t on t.id = d.traslado_id
   where t.estado = 'recibido' and d.cantidad_recibida > 0 and d.factor > 0
     and ((d.producto_id = p_de and d.producto_destino_id = p_a) or (d.producto_id = p_a and d.producto_destino_id = p_de))
   order by t.recibido_at desc limit 1
$$;
revoke execute on function public.fn_factor_recordado(uuid, uuid) from public, anon, authenticated;

-- Enviar (igual que en la 122; además usa la equivalencia recordada)
create or replace function public.fn_traspaso_enviar(p_origen uuid, p_destino uuid, p_lineas jsonb,
                                                    p_motivo text default null, p_personal uuid default null,
                                                    p_fecha timestamptz default now(), p_recibe text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_num text; v_loc uuid; r record; v_lineas jsonb; ln jsonb; v_f numeric; v_lin jsonb := '[]';
        v_loc_dest uuid; v_dest uuid; v_factor numeric; v_alm uuid; v_entre boolean;
begin
  select local_id into v_loc from almacen where id = p_origen;
  if v_loc is null or not exists (select 1 from almacen where id = p_destino) then raise exception 'Almacén no válido'; end if;
  if p_origen = p_destino then raise exception 'El origen y el destino deben ser distintos'; end if;
  if not fn_puede('traslados', 'escribir') or not fn_tiene_local(v_loc) then
    raise exception 'No autorizado: solo el almacén de origen puede enviar este traspaso';
  end if;
  if jsonb_array_length(coalesce(p_lineas, '[]')) = 0 then raise exception 'El traspaso no tiene productos'; end if;
  select local_id into v_loc_dest from almacen where id = p_destino;
  v_entre := v_loc_dest <> v_loc;
  -- entre negocios se elige solo el negocio: el traspaso queda a nombre de su almacén principal
  if v_entre then
    select id into p_destino from almacen where local_id = v_loc_dest and tipo = 'almacen' and activo
     order by es_principal desc, codigo limit 1;
  end if;

  for ln in select * from jsonb_array_elements(p_lineas) loop
    v_f := case when nullif(ln->>'unidad_id', '') is null then 1
                else coalesce(fn_factor_unidad((ln->>'producto_id')::uuid, (ln->>'unidad_id')::uuid), nullif(ln->>'equivale', '')::numeric) end;
    if v_f is null or v_f <= 0 then
      raise exception 'No se puede enviar "%" en esa unidad: indique en la ficha del producto cuánto trae cada unidad',
        (select nombre from producto where id = (ln->>'producto_id')::uuid);
    end if;
    v_lin := v_lin || (ln || jsonb_build_object('cantidad_envio', (ln->>'cantidad')::numeric,
                                                'cantidad', round((ln->>'cantidad')::numeric * v_f, 3)));
  end loop;
  p_lineas := v_lin;

  for r in
    select (x->>'producto_id')::uuid producto_id, sum((x->>'cantidad')::numeric) cant
    from jsonb_array_elements(p_lineas) x group by 1
  loop
    if r.cant is null or r.cant <= 0 then raise exception 'Las cantidades deben ser mayores a cero'; end if;
    if coalesce((select cantidad from stock where producto_id = r.producto_id and almacen_id = p_origen), 0) < r.cant then
      raise exception 'Stock insuficiente de "%" (disponible %, a enviar %)',
        (select nombre from producto where id = r.producto_id),
        fn_num(coalesce((select cantidad from stock where producto_id = r.producto_id and almacen_id = p_origen), 0)), fn_num(r.cant);
    end if;
  end loop;

  insert into traslado (fecha, almacen_origen_id, almacen_destino_id, motivo, entrega_personal_id, recibe, estado)
  values (p_fecha, p_origen, p_destino, p_motivo, p_personal, nullif(upper(btrim(coalesce(p_recibe, ''))), ''), 'pendiente')
  returning id, numero into v_id, v_num;

  for ln in select * from jsonb_array_elements(p_lineas) loop
    if v_entre then
      -- otro negocio: su producto (sin crear nada) y el almacén donde ya está; lo que falte lo elige quien recibe
      v_dest := fn_producto_equivalente((ln->>'producto_id')::uuid, v_loc_dest);
      v_factor := case when v_dest is null then null else coalesce(fn_factor_productos((ln->>'producto_id')::uuid, v_dest),
                                                                    fn_factor_recordado((ln->>'producto_id')::uuid, v_dest)) end;
      if v_dest is not null and v_factor is null then v_dest := null; end if;
      v_alm := case when v_dest is null then null else fn_almacen_de_producto(v_dest, v_loc_dest) end;
    else
      v_dest := (ln->>'producto_id')::uuid; v_factor := 1; v_alm := p_destino;
    end if;
    insert into traslado_detalle (traslado_id, producto_id, cantidad, precio, fecha_vencimiento, observacion,
                                  producto_destino_id, factor, unidad_envio_id, cantidad_envio, almacen_destino_id)
    values (v_id, (ln->>'producto_id')::uuid, (ln->>'cantidad')::numeric,
            coalesce((select costo_promedio from stock s where s.producto_id = (ln->>'producto_id')::uuid and s.almacen_id = p_origen), 0),
            nullif(ln->>'fecha_vencimiento','')::date, ln->>'observacion',
            v_dest, coalesce(v_factor, 1), coalesce(nullif(ln->>'unidad_id', '')::uuid, (select unidad_id from producto where id = (ln->>'producto_id')::uuid)),
            (ln->>'cantidad_envio')::numeric, v_alm);
  end loop;

  select jsonb_agg(jsonb_build_object('producto_id', producto_id, 'cantidad', cantidad, 'observacion', observacion))
    into v_lineas from traslado_detalle where traslado_id = v_id;
  perform fn_registrar_movimiento('traslado_salida', p_origen, v_lineas, p_fecha, null, v_num,
            coalesce(p_motivo, 'Traspaso'), p_personal, 'traslado', v_id);

  return jsonb_build_object('id', v_id, 'numero', v_num);
end $$;

-- Recibir (igual que en la 122; además acepta «cantidad_destino»: lo que entra, en la unidad de quien recibe)
create or replace function public.fn_traspaso_recibir(p_traslado uuid, p_lineas jsonb,
                                                     p_personal uuid default null, p_fecha timestamptz default now())
returns void language plpgsql security definer set search_path = public as $$
declare
  v_t traslado%rowtype; v_ok integer; x jsonb; v_det traslado_detalle%rowtype; v_cant numeric;
  v_entrada jsonb := '[]'; v_devolucion jsonb := '[]'; v_alm uuid; v_prod uuid; v_factor numeric; v_nombre text;
  p record; lt record; v_rec numeric; v_rech numeric; v_toma numeric; v_dev uuid; l jsonb; v_lote uuid; a record;
  v_entre boolean;
begin
  select * into v_t from traslado where id = p_traslado for update;
  if v_t.id is null then raise exception 'No existe el traspaso'; end if;
  if v_t.estado is distinct from 'pendiente' then raise exception 'El traspaso % ya no está pendiente', v_t.numero; end if;
  if not fn_puede('traslados', 'escribir') or not fn_tiene_local(v_t.local_destino_id) then
    raise exception 'No autorizado: solo el almacén de destino puede recibir este traspaso';
  end if;
  v_entre := v_t.local_origen_id <> v_t.local_destino_id;

  -- 1) cada línea: cantidad (0 = rechazada, nunca más de lo enviado), almacén y producto
  for x in select * from jsonb_array_elements(coalesce(p_lineas, '[]')) loop
    select * into v_det from traslado_detalle where id = (x->>'detalle_id')::uuid and traslado_id = p_traslado;
    if v_det.id is null then raise exception 'Hay un producto que no pertenece a este traspaso'; end if;
    select nombre into v_nombre from producto where id = v_det.producto_id;
    v_cant := coalesce((x->>'cantidad')::numeric, 0);
    if v_cant < 0 then raise exception 'La cantidad recibida no puede ser negativa'; end if;
    if v_cant > v_det.cantidad then
      raise exception 'No puede recibir más de lo enviado de "%" (enviado %, recibe %)', v_nombre, fn_num(v_det.cantidad), fn_num(v_cant);
    end if;
    v_prod := v_det.producto_destino_id; v_factor := v_det.factor;
    -- interno (01 → 02 del mismo negocio): entra tal cual al almacén elegido al enviar
    v_alm := case when v_entre then coalesce(nullif(x->>'almacen_id', '')::uuid, v_det.almacen_destino_id)
                  else v_t.almacen_destino_id end;
    if v_cant > 0 and v_entre then
      -- el producto: el que eligió quien recibe, uno nuevo (si lo pidió) o el que el sistema encontró
      if nullif(x->>'producto_id', '') is not null then
        v_prod := (x->>'producto_id')::uuid;
        if not exists (select 1 from producto_local where producto_id = v_prod and local_id = v_t.local_destino_id) then
          raise exception 'El producto elegido para "%" no es de este negocio', v_nombre;
        end if;
      elsif coalesce((x->>'nuevo')::boolean, false) then
        v_prod := fn_producto_en_local(v_det.producto_id, v_t.local_destino_id);
      end if;
      if v_prod is null then
        raise exception 'Indique cuál de sus productos es "%" o márquelo como producto nuevo', v_nombre;
      end if;
      if v_prod <> v_det.producto_id then
        -- la conversión: la del sistema o, si las fichas llevan unidades distintas, lo que escribió quien recibe
        v_factor := coalesce(fn_factor_productos(v_det.producto_id, v_prod),
                             round(nullif(greatest(coalesce(nullif(x->>'cantidad_destino', '')::numeric, 0), 0), 0) / v_cant, 6));
        if coalesce(v_factor, 0) <= 0 then
          raise exception 'Indique cuántos % de "%" entran a su stock',
            (select u.codigo from producto z join unidad_medida u on u.id = z.unidad_id where z.id = v_prod), v_nombre;
        end if;
        -- quedan unidos: el próximo traspaso ya los reconoce
        update producto set maestro_id = (select maestro_id from producto where id = v_prod)
         where maestro_id = (select maestro_id from producto where id = v_det.producto_id);
      else
        v_factor := 1;
      end if;
      if v_alm is null then raise exception 'Elija a qué almacén entra "%"', v_nombre; end if;
      if not exists (select 1 from almacen where id = v_alm and local_id = v_t.local_destino_id) then
        raise exception 'El almacén elegido para "%" no es de este negocio', v_nombre;
      end if;
    end if;
    update traslado_detalle set cantidad_recibida = v_cant, cantidad_rechazada = cantidad - v_cant,
                                almacen_destino_id = v_alm, producto_destino_id = v_prod, factor = coalesce(v_factor, factor)
     where id = v_det.id;
  end loop;
  update traslado_detalle set cantidad_recibida = 0, cantidad_rechazada = cantidad
  where traslado_id = p_traslado and cantidad_recibida is null;

  select count(*) into v_ok from traslado_detalle where traslado_id = p_traslado and cantidad_recibida > 0;
  if v_ok = 0 then raise exception 'No aceptó ningún producto: use "Rechazar todo" e indique el motivo'; end if;

  -- 2) por producto y destino: lo aceptado entra con el producto y la unidad del que recibe; lo no aceptado vuelve
  for p in
    select d.producto_id, d.producto_destino_id, d.factor, d.almacen_destino_id,
           sum(d.cantidad_recibida) rec, sum(d.cantidad_rechazada) rech, max(d.precio) precio,
           max(d.fecha_vencimiento) fv, pr.controla_lote
    from traslado_detalle d join producto pr on pr.id = d.producto_id
    where d.traslado_id = p_traslado
    group by d.producto_id, d.producto_destino_id, d.factor, d.almacen_destino_id, pr.controla_lote
  loop
    v_rec := p.rec; v_rech := p.rech;
    if p.controla_lote then
      for lt in
        select lo.id, lo.fecha_ingreso, lo.fecha_vencimiento, sum(lc.cantidad) cant
        from movimiento m
        join movimiento_detalle md on md.movimiento_id = m.id and md.producto_id = p.producto_id
        join lote_consumo lc on lc.detalle_id = md.id
        join lote lo on lo.id = lc.lote_id
        where m.referencia_tipo = 'traslado' and m.referencia_id = p_traslado and m.tipo = 'traslado_salida' and not m.anulado
        group by lo.id, lo.fecha_ingreso, lo.fecha_vencimiento
        order by lo.fecha_vencimiento nulls last, lo.fecha_ingreso
      loop
        v_toma := least(v_rec, lt.cant);
        if v_toma > 0 then
          v_entrada := v_entrada || jsonb_build_object('almacen', p.almacen_destino_id, 'producto_id', coalesce(p.producto_destino_id, p.producto_id),
                         'cantidad', round(v_toma * p.factor, 4), 'costo_unitario', round(p.precio / p.factor, 4), 'fecha_vencimiento', lt.fecha_vencimiento);
          v_rec := v_rec - v_toma;
        end if;
        v_toma := least(v_rech, lt.cant - greatest(v_toma, 0));
        if v_toma > 0 then
          v_devolucion := v_devolucion || jsonb_build_object('producto_id', p.producto_id, 'cantidad', v_toma,
                            'costo_unitario', p.precio, 'fecha_vencimiento', lt.fecha_vencimiento, 'lote_origen', lt.id);
          v_rech := v_rech - v_toma;
        end if;
      end loop;
    end if;
    if v_rec > 0 then
      v_entrada := v_entrada || jsonb_build_object('almacen', p.almacen_destino_id, 'producto_id', coalesce(p.producto_destino_id, p.producto_id),
                     'cantidad', round(v_rec * p.factor, 4), 'costo_unitario', round(p.precio / p.factor, 4), 'fecha_vencimiento', p.fv);
    end if;
    if v_rech > 0 then
      v_devolucion := v_devolucion || jsonb_build_object('producto_id', p.producto_id, 'cantidad', v_rech,
                        'costo_unitario', p.precio, 'fecha_vencimiento', p.fv);
    end if;
  end loop;

  -- una entrada por almacén que recibe
  for a in select distinct (e->>'almacen')::uuid as id from jsonb_array_elements(v_entrada) e loop
    perform fn_registrar_movimiento('traslado_entrada', a.id,
              (select jsonb_agg(e - 'almacen') from jsonb_array_elements(v_entrada) e where (e->>'almacen')::uuid = a.id),
              p_fecha, null, v_t.numero, 'Traspaso ' || v_t.numero || ' recibido', p_personal, 'traslado', p_traslado);
  end loop;

  if jsonb_array_length(v_devolucion) > 0 then
    v_dev := fn_registrar_movimiento('traslado_entrada', v_t.almacen_origen_id, v_devolucion, p_fecha, null, v_t.numero,
               'Devolución: no aceptado en la recepción del traspaso ' || v_t.numero, null, 'traslado', p_traslado);
    for l in select * from jsonb_array_elements(v_devolucion) loop
      continue when l->>'lote_origen' is null;
      select id into v_lote from lote
       where movimiento_id = v_dev and producto_id = (l->>'producto_id')::uuid
         and cantidad_inicial = (l->>'cantidad')::numeric and cantidad_disponible = (l->>'cantidad')::numeric
       order by id limit 1;
      continue when v_lote is null;
      update lote set cantidad_disponible = cantidad_disponible + (l->>'cantidad')::numeric where id = (l->>'lote_origen')::uuid;
      delete from lote where id = v_lote;
    end loop;
  end if;

  update traslado set estado = 'recibido', recibido_at = p_fecha, recibido_por = auth.uid(),
                      recibe_personal_id = coalesce(p_personal, recibe_personal_id)
  where id = p_traslado;
end $$;

notify pgrst, 'reload schema';
