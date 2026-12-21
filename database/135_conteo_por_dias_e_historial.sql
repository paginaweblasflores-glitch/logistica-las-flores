-- =============================================================================
-- 135 · Utensilios: el conteo puede durar días («Guardar avance») y se cierra con «Conteo terminado»
--  · Cada área tiene a lo más un conteo EN CURSO. «Guardar avance» solo guarda lo contado (se puede corregir).
--  · «Conteo terminado»: recién ahí se actualiza el stock, se registran las roturas (con su descuento) y
--    el conteo queda en el historial con su número (N° 1, 2, 3… por área). Lo no contado no cambia.
--  · Las cantidades puestas desde la lista o «Editar» quedan como «ajuste» (no salen en el historial de conteos).
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar.
-- =============================================================================
alter table public.utensilio_conteo add column if not exists tipo text not null default 'conteo';      -- conteo | ajuste
alter table public.utensilio_conteo add column if not exists estado text not null default 'terminado'; -- abierto | terminado
alter table public.utensilio_conteo add column if not exists numero integer;
alter table public.utensilio_conteo add column if not exists terminado_at timestamptz;
alter table public.utensilio_conteo_detalle add column if not exists responsables text[];

-- lo ya registrado: ajustes (cantidad inicial / correcciones) y conteos numerados por área
update public.utensilio_conteo set tipo = 'ajuste'
 where observacion in ('Cantidad inicial', 'Corrección desde Editar') and tipo <> 'ajuste';
update public.utensilio_conteo c set numero = x.n, terminado_at = coalesce(c.terminado_at, c.fecha)
  from (select id, row_number() over (partition by area_id order by fecha, id) as n
          from public.utensilio_conteo where tipo = 'conteo') x
 where x.id = c.id and c.numero is null;
create unique index if not exists ux_utensilio_conteo_numero on public.utensilio_conteo (area_id, numero) where tipo = 'conteo';
create unique index if not exists ux_utensilio_conteo_abierto on public.utensilio_conteo (area_id) where estado = 'abierto';

-- Cantidad desde la lista o «Editar»: es un ajuste, no un conteo
create or replace function public.fn_ut_poner_cantidad(p_utensilio uuid, p_cantidad integer, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_u utensilio%rowtype; v_c uuid;
begin
  select * into v_u from utensilio where id = p_utensilio and activo for update;
  if v_u.id is null then raise exception 'Utensilio no encontrado.'; end if;
  if not fn_ut_ve_area(v_u.area_id) then raise exception 'Solo el jefe del área (o Logística) cambia la cantidad de sus utensilios.'; end if;
  if p_cantidad is null or p_cantidad < 0 then raise exception 'Escriba una cantidad entera (0 o más).'; end if;
  if v_u.contado_at is not null and v_u.stock = p_cantidad then return; end if;   -- no cambió
  insert into utensilio_conteo (area_id, observacion, tipo, terminado_at)
  values (v_u.area_id, coalesce(nullif(trim(p_motivo), ''), case when v_u.contado_at is null then 'Cantidad inicial' else 'Corrección desde Editar' end), 'ajuste', now())
  returning id into v_c;
  insert into utensilio_conteo_detalle (conteo_id, utensilio_id, anterior, contado) values (v_c, v_u.id, v_u.stock, p_cantidad);
  update utensilio set stock = p_cantidad, contado_at = now() where id = v_u.id;
end $$;

-- Guardar avance: reemplaza lo guardado del conteo en curso por lo que viene (crea el conteo si no hay)
-- p_items: [{id, contado, motivo?, explicacion?, responsables?: [nombres]}]
create or replace function public.fn_ut_guardar_avance(p_area uuid, p_items jsonb, p_observacion text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; x jsonb; v_u utensilio%rowtype; v_cont numeric; v_ids uuid[] := '{}';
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
    insert into utensilio_conteo_detalle (conteo_id, utensilio_id, anterior, contado, motivo, explicacion, responsables)
    values (v_id, v_u.id, v_u.stock, v_cont, nullif(x->>'motivo', ''), nullif(trim(x->>'explicacion'), ''),
            (select array_agg(distinct upper(regexp_replace(trim(n), '\s+', ' ', 'g')))
               from jsonb_array_elements_text(coalesce(x->'responsables', '[]'::jsonb)) n where nullif(trim(n), '') is not null))
    on conflict (conteo_id, utensilio_id) do update
      set anterior = excluded.anterior, contado = excluded.contado, motivo = excluded.motivo,
          explicacion = excluded.explicacion, responsables = excluded.responsables;
  end loop;
  delete from utensilio_conteo_detalle where conteo_id = v_id and not (utensilio_id = any (v_ids));
  return v_id;
end $$;

-- Terminar: guarda lo último, actualiza el stock, registra roturas y cierra el conteo
create or replace function public.fn_ut_terminar_conteo(p_area uuid, p_items jsonb, p_observacion text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; d record; v_falta integer; v_rot uuid; v_nom text; v_col uuid;
begin
  v_id := fn_ut_guardar_avance(p_area, p_items, p_observacion);
  if not exists (select 1 from utensilio_conteo_detalle where conteo_id = v_id) then
    raise exception 'Escriba la cantidad contada de al menos un utensilio.';
  end if;
  for d in select cd.*, u.nombre, u.stock, u.contado_at, u.costo, u.area_id
             from utensilio_conteo_detalle cd join utensilio u on u.id = cd.utensilio_id
            where cd.conteo_id = v_id for update of u loop
    v_falta := case when d.contado_at is null then 0 else greatest(d.stock - d.contado, 0) end;
    if v_falta = 0 then
      update utensilio_conteo_detalle set motivo = null, explicacion = null, responsables = null, anterior = d.stock
       where conteo_id = v_id and utensilio_id = d.utensilio_id;
    else
      if d.motivo is null then raise exception 'Faltan % de %: indique si es rotura u otro motivo.', v_falta, d.nombre; end if;
      if d.motivo = 'otro' and d.explicacion is null then raise exception 'Escriba el motivo del faltante de %.', d.nombre; end if;
      if d.motivo = 'rotura' and coalesce(array_length(d.responsables, 1), 0) = 0 then raise exception 'Marque quién o quiénes rompieron %.', d.nombre; end if;
      update utensilio_conteo_detalle set anterior = d.stock,
             explicacion = case when d.motivo = 'otro' then d.explicacion end,
             responsables = case when d.motivo = 'rotura' then d.responsables end
       where conteo_id = v_id and utensilio_id = d.utensilio_id;
      if d.motivo = 'rotura' then
        insert into utensilio_rotura (area_id, utensilio_id, fecha, cantidad, costo, reconocida, observacion, conteo_id)
        values (d.area_id, d.utensilio_id, fn_ut_hoy(), v_falta, d.costo, array_length(d.responsables, 1) = 1, 'Faltante del conteo', v_id)
        returning id into v_rot;
        foreach v_nom in array d.responsables loop
          insert into utensilio_colaborador (nombre) values (v_nom)
          on conflict (upper(nombre)) do update set activo = true
          returning id into v_col;
          insert into utensilio_rotura_colaborador (rotura_id, colaborador_id) values (v_rot, v_col);
        end loop;
      end if;
    end if;
    update utensilio set stock = d.contado, contado_at = now() where id = d.utensilio_id;
  end loop;
  update utensilio_conteo set estado = 'terminado', terminado_at = now() where id = v_id;
  return v_id;
end $$;

grant execute on function public.fn_ut_guardar_avance(uuid, jsonb, text), public.fn_ut_terminar_conteo(uuid, jsonb, text) to authenticated;
notify pgrst, 'reload schema';

select tipo, estado, count(*) as conteos from public.utensilio_conteo group by 1, 2 order by 1, 2;
