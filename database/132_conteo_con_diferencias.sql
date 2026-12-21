-- =============================================================================
-- 132 · Utensilios: el conteo explica cada faltante (como el conteo del almacén); ya no hay «Registrar rotura»
--  · En el conteo, si lo contado es MENOS que el stock, el faltante se explica:
--      - «Rotura»: se marcan el o los responsables (de la lista de Personal). El sistema calcula el descuento:
--        faltante × precio; uno paga todo, varios en partes iguales (igual que antes).
--      - «Otro motivo»: se escribe el motivo y queda anotado (sin descuento).
--  · Si lo contado es MÁS (sobra) o es la primera vez, solo se anota.
--  · Anular una rotura que salió de un conteo quita el descuento pero no devuelve stock (lo contado es lo real).
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar.
-- =============================================================================
alter table public.utensilio_conteo_detalle add column if not exists motivo text;      -- 'rotura' | 'otro'
alter table public.utensilio_conteo_detalle add column if not exists explicacion text; -- el motivo escrito (otro)
alter table public.utensilio_rotura add column if not exists conteo_id uuid references public.utensilio_conteo(id);

-- p_items: [{id, contado, motivo?: 'rotura'|'otro', explicacion?: text, responsables?: [nombres]}]
create or replace function public.fn_ut_registrar_conteo(p_area uuid, p_items jsonb, p_observacion text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; x jsonb; v_u utensilio%rowtype; v_cont integer; v_falta integer; v_motivo text; v_expl text;
        v_nombres text[]; v_rot uuid; v_nom text; v_col uuid;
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
    v_falta := case when v_u.contado_at is null then 0 else greatest(v_u.stock - v_cont, 0) end;
    v_motivo := nullif(x->>'motivo', ''); v_expl := nullif(trim(x->>'explicacion'), '');
    if v_falta = 0 then v_motivo := null; v_expl := null;
    elsif v_motivo is null then raise exception 'Faltan % de %: indique si es rotura u otro motivo.', v_falta, v_u.nombre;
    elsif v_motivo = 'otro' and v_expl is null then raise exception 'Escriba el motivo del faltante de %.', v_u.nombre;
    elsif v_motivo not in ('rotura', 'otro') then raise exception 'Motivo no válido para %.', v_u.nombre;
    end if;

    insert into utensilio_conteo_detalle (conteo_id, utensilio_id, anterior, contado, motivo, explicacion)
    values (v_id, v_u.id, v_u.stock, v_cont, v_motivo, case when v_motivo = 'otro' then v_expl end);

    if v_motivo = 'rotura' then
      select array_agg(distinct upper(regexp_replace(trim(n), '\s+', ' ', 'g'))) into v_nombres
        from jsonb_array_elements_text(coalesce(x->'responsables', '[]'::jsonb)) n where nullif(trim(n), '') is not null;
      if coalesce(array_length(v_nombres, 1), 0) = 0 then raise exception 'Marque quién o quiénes rompieron %.', v_u.nombre; end if;
      insert into utensilio_rotura (area_id, utensilio_id, fecha, cantidad, costo, reconocida, observacion, conteo_id)
      values (v_u.area_id, v_u.id, fn_ut_hoy(), v_falta, v_u.costo, array_length(v_nombres, 1) = 1, 'Faltante del conteo', v_id)
      returning id into v_rot;
      foreach v_nom in array v_nombres loop
        insert into utensilio_colaborador (nombre) values (v_nom)
        on conflict (upper(nombre)) do update set activo = true
        returning id into v_col;
        insert into utensilio_rotura_colaborador (rotura_id, colaborador_id) values (v_rot, v_col);
      end loop;
    end if;
    update utensilio set stock = v_cont, contado_at = now() where id = v_u.id;
  end loop;
  return v_id;
end $$;

-- Anular: la rotura de un conteo solo quita el descuento (lo contado es lo que hay)
create or replace function public.fn_ut_anular_rotura(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_r utensilio_rotura%rowtype;
begin
  select * into v_r from utensilio_rotura where id = p_id for update;
  if v_r.id is null or v_r.anulada then raise exception 'Rotura no encontrada o ya anulada.'; end if;
  if v_r.area_id is distinct from fn_ut_mi_area() then raise exception 'Solo el jefe del área anula sus roturas.'; end if;
  if not fn_ut_mes_abierto(v_r.fecha) then raise exception 'Ese mes ya está cerrado.'; end if;
  update utensilio_rotura set anulada = true, anulada_at = now() where id = p_id;
  if v_r.conteo_id is null then
    update utensilio set stock = stock + v_r.cantidad where id = v_r.utensilio_id;
  end if;
end $$;

notify pgrst, 'reload schema';
