-- =============================================================================
-- 130 · Utensilios: el precio lo pone solo Logística (Fernanda); el jefe del área solo lo ve
--  (vuelve a como era antes de la 129 en esa parte; la cantidad y dar de baja siguen igual)
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar.
-- =============================================================================
create or replace function public.fn_ut_fijar_costo(p_utensilio uuid, p_costo numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not fn_ut_es_logistica() then raise exception 'Solo Logística pone el precio de los utensilios.'; end if;
  if p_costo is not null and p_costo < 0 then raise exception 'El precio no puede ser negativo.'; end if;
  update utensilio set costo = round(p_costo, 2) where id = p_utensilio;
  if not found then raise exception 'Utensilio no encontrado.'; end if;
  if p_costo is not null then
    update utensilio_rotura set costo = round(p_costo, 2)
     where utensilio_id = p_utensilio and costo is null and not anulada and fn_ut_mes_abierto(fecha);
  end if;
end $$;
notify pgrst, 'reload schema';
