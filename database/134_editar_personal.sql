-- =============================================================================
-- 134 · Personal de utensilios: corregir el nombre (Logística o un jefe de área)
--  · Sus roturas y descuentos ya registrados quedan con el nombre corregido.
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar.
-- =============================================================================
create or replace function public.fn_ut_editar_personal(p_id uuid, p_nombre text) returns void
language plpgsql security definer set search_path = public as $$
declare v_n text := upper(regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g'));
begin
  if not (fn_ut_es_logistica() or fn_ut_mi_area() is not null) then raise exception 'Solo Logística o un jefe de área edita el personal.'; end if;
  if v_n = '' then raise exception 'Escriba los apellidos y nombres.'; end if;
  if exists (select 1 from utensilio_colaborador where upper(nombre) = v_n and id <> p_id) then
    raise exception '% ya existe en la lista (o fue quitado: agréguelo de nuevo).', v_n;
  end if;
  update utensilio_colaborador set nombre = v_n where id = p_id and activo;
  if not found then raise exception 'Persona no encontrada.'; end if;
end $$;
grant execute on function public.fn_ut_editar_personal(uuid, text) to authenticated;
notify pgrst, 'reload schema';
