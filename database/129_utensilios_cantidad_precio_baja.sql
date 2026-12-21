-- =============================================================================
-- 129 · Utensilios: cantidad y precio desde la lista o desde Editar, y dar de baja
--  · El jefe del área (y Logística) escribe la cantidad sin esperar el conteo: queda registrada como conteo
--    («Cantidad inicial» o «Corrección desde Editar»), con lo que había antes. Desde ahí ya se registran roturas.
--  · El precio también lo puede poner el jefe de su área (antes solo Logística); Logística lo sigue pudiendo cambiar.
--  · Dar de baja: el utensilio deja de salir en la lista, el conteo y las roturas; sus roturas pasadas se conservan.
--    Si después se agrega otra vez con el mismo nombre, vuelve el mismo (reactivado).
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar.
-- =============================================================================

-- Precio: el jefe de su área o Logística
create or replace function public.fn_ut_fijar_costo(p_utensilio uuid, p_costo numeric) returns void
language plpgsql security definer set search_path = public as $$
declare v_area uuid;
begin
  select area_id into v_area from utensilio where id = p_utensilio;
  if v_area is null then raise exception 'Utensilio no encontrado.'; end if;
  if not fn_ut_ve_area(v_area) then raise exception 'Solo el jefe del área (o Logística) pone el precio de sus utensilios.'; end if;
  if p_costo is not null and p_costo < 0 then raise exception 'El precio no puede ser negativo.'; end if;
  update utensilio set costo = round(p_costo, 2) where id = p_utensilio;
  if p_costo is not null then
    update utensilio_rotura set costo = round(p_costo, 2)
     where utensilio_id = p_utensilio and costo is null and not anulada and fn_ut_mes_abierto(fecha);
  end if;
end $$;

-- Cantidad de un utensilio (desde la lista o desde Editar): queda como un conteo de ese utensilio
create or replace function public.fn_ut_poner_cantidad(p_utensilio uuid, p_cantidad integer, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_u utensilio%rowtype; v_c uuid;
begin
  select * into v_u from utensilio where id = p_utensilio and activo for update;
  if v_u.id is null then raise exception 'Utensilio no encontrado.'; end if;
  if not fn_ut_ve_area(v_u.area_id) then raise exception 'Solo el jefe del área (o Logística) cambia la cantidad de sus utensilios.'; end if;
  if p_cantidad is null or p_cantidad < 0 then raise exception 'Escriba una cantidad entera (0 o más).'; end if;
  if v_u.contado_at is not null and v_u.stock = p_cantidad then return; end if;   -- no cambió
  insert into utensilio_conteo (area_id, observacion)
  values (v_u.area_id, coalesce(nullif(trim(p_motivo), ''), case when v_u.contado_at is null then 'Cantidad inicial' else 'Corrección desde Editar' end))
  returning id into v_c;
  insert into utensilio_conteo_detalle (conteo_id, utensilio_id, anterior, contado) values (v_c, v_u.id, v_u.stock, p_cantidad);
  update utensilio set stock = p_cantidad, contado_at = now() where id = v_u.id;
end $$;

-- Dar de baja
create or replace function public.fn_ut_dar_de_baja(p_utensilio uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_area uuid;
begin
  select area_id into v_area from utensilio where id = p_utensilio and activo;
  if v_area is null then raise exception 'Utensilio no encontrado (quizá ya se dio de baja).'; end if;
  if not fn_ut_ve_area(v_area) then raise exception 'Solo el jefe del área (o Logística) da de baja sus utensilios.'; end if;
  update utensilio set activo = false where id = p_utensilio;
end $$;

-- Agregar: si ya existía uno dado de baja con el mismo nombre, vuelve ese (con su historial)
create or replace function public.fn_ut_guardar_utensilio(
  p_id uuid, p_area uuid, p_nombre text, p_especificacion text default null, p_marca text default null,
  p_ubicacion text default null, p_foto text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_area uuid := p_area; v_id uuid := p_id;
        v_esp text := upper(nullif(trim(p_especificacion), '')); v_marca text := upper(nullif(trim(p_marca), ''));
begin
  if v_id is not null then select area_id into v_area from utensilio where id = v_id; end if;
  if v_area is null or not fn_ut_ve_area(v_area) then raise exception 'Solo el jefe del área (o Logística) modifica sus utensilios.'; end if;
  if nullif(trim(p_nombre), '') is null then raise exception 'Escriba el nombre del utensilio.'; end if;
  if v_id is null then
    select id into v_id from utensilio
     where area_id = v_area and not activo and upper(nombre) = upper(trim(p_nombre))
       and coalesce(upper(especificacion), '') = coalesce(v_esp, '') and coalesce(upper(marca), '') = coalesce(v_marca, '');
    if v_id is not null then
      update utensilio set activo = true, ubicacion = upper(nullif(trim(p_ubicacion), '')), foto = coalesce(p_foto, foto) where id = v_id;
      return v_id;
    end if;
    insert into utensilio (area_id, nombre, especificacion, marca, ubicacion, foto)
    values (v_area, upper(trim(p_nombre)), v_esp, v_marca, upper(nullif(trim(p_ubicacion), '')), p_foto)
    returning id into v_id;
  else
    update utensilio set nombre = upper(trim(p_nombre)), especificacion = v_esp, marca = v_marca,
           ubicacion = upper(nullif(trim(p_ubicacion), '')), foto = coalesce(p_foto, foto)
     where id = v_id;
  end if;
  return v_id;
exception when unique_violation then
  raise exception 'Ese utensilio ya está en la lista del área.';
end $$;

grant execute on function public.fn_ut_poner_cantidad(uuid, integer, text) to authenticated;
grant execute on function public.fn_ut_dar_de_baja(uuid) to authenticated;
notify pgrst, 'reload schema';
