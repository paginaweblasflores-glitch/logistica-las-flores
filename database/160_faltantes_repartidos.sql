-- =============================================================================
-- 160 · Utensilios: lo que falta en un conteo se puede repartir en varios motivos
--  Faltan 2 vasos: 1 «Rotura» (con su responsable y su descuento) y 1 «Otro motivo» (se retiró: sin descuento).
--  También: lo que rompió cada persona por separado. Las cantidades deben sumar justo lo que falta.
--  Los conteos anteriores y los que están en curso siguen igual (quedan con un solo motivo).
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar.
-- =============================================================================
-- [{cantidad, motivo: 'rotura'|'otro'|null, explicacion, responsables: [nombres]}]
alter table public.utensilio_conteo_detalle add column if not exists partes jsonb not null default '[]';

update public.utensilio_conteo_detalle d set partes = jsonb_build_array(jsonb_build_object(
    'cantidad', d.anterior - d.contado, 'motivo', d.motivo, 'explicacion', d.explicacion, 'responsables', coalesce(to_jsonb(d.responsables), '[]')))
 where d.partes = '[]' and d.motivo is not null and d.anterior > d.contado;

-- Guardar avance: reemplaza lo guardado del conteo en curso por lo que viene (crea el conteo si no hay)
-- p_items: [{id, contado, partes: [...]}]; sin «partes» (pantalla anterior) vale motivo/explicacion/responsables para todo lo que falta
create or replace function public.fn_ut_guardar_avance(p_area uuid, p_items jsonb, p_observacion text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; x jsonb; v_u utensilio%rowtype; v_cont numeric; v_ids uuid[] := '{}'; v_falta integer; v_partes jsonb;
begin
  if p_area is null or p_area is distinct from fn_ut_mi_area() then raise exception 'Solo el jefe del área registra su conteo.'; end if;
  if jsonb_typeof(p_items) <> 'array' then raise exception 'Conteo no válido.'; end if;
  select id into v_id from utensilio_conteo where area_id = p_area and estado = 'abierto' for update;
  if v_id is null then
    perform pg_advisory_xact_lock(hashtext('ut_conteo_' || p_area));
    insert into utensilio_conteo (area_id, tipo, estado, numero)
    values (p_area, 'conteo', 'abierto', coalesce((select max(numero) from utensilio_conteo where area_id = p_area and tipo = 'conteo'), 0) + 1)
    returning id into v_id;
  end if;
  update utensilio_conteo set observacion = nullif(trim(p_observacion), '') where id = v_id;
  for x in select * from jsonb_array_elements(p_items) loop
    select * into v_u from utensilio where id = (x->>'id')::uuid and area_id = p_area and activo;
    if v_u.id is null then continue; end if;   -- dado de baja mientras tanto
    v_cont := (x->>'contado')::numeric;
    if v_cont is null or v_cont < 0 or v_cont <> trunc(v_cont) then
      raise exception 'Cantidad no válida para %: escriba un número entero (0 o más).', v_u.nombre;
    end if;
    v_ids := v_ids || v_u.id;
    v_falta := case when v_u.contado_at is null then 0 else greatest(v_u.stock - v_cont, 0) end;
    v_partes := coalesce(x->'partes', case when nullif(x->>'motivo', '') is null then '[]' else jsonb_build_array(x || jsonb_build_object('cantidad', v_falta)) end);
    if exists (select 1 from jsonb_array_elements(v_partes) p where coalesce((p->>'cantidad')::numeric, 0) < 1 or (p->>'cantidad')::numeric <> trunc((p->>'cantidad')::numeric)) and v_falta > 0 then
      raise exception 'Revise cuántos faltantes de % van en cada motivo: escriba números enteros.', v_u.nombre;
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('cantidad', (p->>'cantidad')::numeric::int, 'motivo', m.motivo,
             'explicacion', case when m.motivo = 'otro' then nullif(trim(p->>'explicacion'), '') end,
             'responsables', case when m.motivo = 'rotura' then (select coalesce(jsonb_agg(distinct upper(regexp_replace(trim(n), '\s+', ' ', 'g'))), '[]')
                from jsonb_array_elements_text(coalesce(p->'responsables', '[]')) n where nullif(trim(n), '') is not null) else '[]' end) order by i), '[]')
      into v_partes from jsonb_array_elements(v_partes) with ordinality t(p, i) cross join lateral (select nullif(p->>'motivo', '') motivo) m where v_falta > 0;
    insert into utensilio_conteo_detalle (conteo_id, utensilio_id, anterior, contado, partes, motivo, explicacion, responsables)
    values (v_id, v_u.id, v_u.stock, v_cont, v_partes, v_partes->0->>'motivo', v_partes->0->>'explicacion',
            (select array_agg(n) from jsonb_array_elements_text(v_partes->0->'responsables') n))   -- el primero, como antes
    on conflict (conteo_id, utensilio_id) do update
      set anterior = excluded.anterior, contado = excluded.contado, partes = excluded.partes, motivo = excluded.motivo,
          explicacion = excluded.explicacion, responsables = excluded.responsables;
  end loop;
  delete from utensilio_conteo_detalle where conteo_id = v_id and not (utensilio_id = any (v_ids));
  return v_id;
end $$;

-- Terminar: guarda lo último, actualiza el stock, registra una rotura por cada parte rota y cierra el conteo
create or replace function public.fn_ut_terminar_conteo(p_area uuid, p_items jsonb, p_observacion text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; d record; p jsonb; v_falta integer; v_suma integer; v_rot uuid; v_nom text; v_col uuid;
begin
  v_id := fn_ut_guardar_avance(p_area, p_items, p_observacion);
  if not exists (select 1 from utensilio_conteo_detalle where conteo_id = v_id) then
    raise exception 'Escriba la cantidad contada de al menos un utensilio.';
  end if;
  for d in select cd.*, u.nombre, u.stock, u.contado_at, u.costo, u.area_id
             from utensilio_conteo_detalle cd join utensilio u on u.id = cd.utensilio_id
            where cd.conteo_id = v_id for update of u loop
    v_falta := case when d.contado_at is null then 0 else greatest(d.stock - d.contado, 0) end;
    if v_falta > 0 then
      if d.partes = '[]' then raise exception 'Faltan % de %: indique si es rotura u otro motivo.', v_falta, d.nombre; end if;
      select sum((x->>'cantidad')::int) into v_suma from jsonb_array_elements(d.partes) x;
      if v_suma <> v_falta then raise exception 'Faltan % de %, pero los motivos suman %.', v_falta, d.nombre, v_suma; end if;
      for p in select * from jsonb_array_elements(d.partes) loop
        if p->>'motivo' is null then raise exception 'Faltan % de %: indique si es rotura u otro motivo.', p->>'cantidad', d.nombre; end if;
        if p->>'motivo' not in ('rotura', 'otro') then raise exception 'Motivo no válido para %.', d.nombre; end if;
        if p->>'motivo' = 'otro' and p->>'explicacion' is null then raise exception 'Escriba el motivo del faltante de %.', d.nombre; end if;
        if p->>'motivo' = 'rotura' then
          if jsonb_array_length(p->'responsables') = 0 then raise exception 'Marque quién o quiénes rompieron %.', d.nombre; end if;
          insert into utensilio_rotura (area_id, utensilio_id, fecha, cantidad, costo, reconocida, observacion, conteo_id)
          values (d.area_id, d.utensilio_id, fn_ut_hoy(), (p->>'cantidad')::int, d.costo, jsonb_array_length(p->'responsables') = 1, 'Faltante del conteo', v_id)
          returning id into v_rot;
          for v_nom in select jsonb_array_elements_text(p->'responsables') loop
            insert into utensilio_colaborador (nombre) values (v_nom)
            on conflict (upper(nombre)) do update set activo = true
            returning id into v_col;
            insert into utensilio_rotura_colaborador (rotura_id, colaborador_id) values (v_rot, v_col);
          end loop;
        end if;
      end loop;
    end if;
    update utensilio set stock = d.contado, contado_at = now() where id = d.utensilio_id;
  end loop;
  update utensilio_conteo set estado = 'terminado', terminado_at = now() where id = v_id;
  return v_id;
end $$;

notify pgrst, 'reload schema';
select count(*) filter (where partes <> '[]') as "faltantes con motivo", count(*) filter (where motivo is not null and partes = '[]') as "sin pasar (debe ser 0)" from public.utensilio_conteo_detalle;
