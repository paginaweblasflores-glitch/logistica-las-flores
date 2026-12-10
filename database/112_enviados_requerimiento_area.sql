-- =============================================================================
-- 112 · Requerimiento de área: lo que Logística ya envió a comprar queda en verde
-- Al descargar (o enviar por WhatsApp) la imagen «Para comprar» con los bienes marcados, esos bienes quedan
-- como «Enviado», igual que en el requerimiento del almacén. Antes la función aceptaba solo requerimientos
-- del almacén; ahora también los de área. Es reejecutable.
-- =============================================================================
create or replace function public.fn_marcar_enviados(p_detalles uuid[], p_enviado boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not fn_puede('requerimientos', 'aprobar') then raise exception 'Solo Logística marca lo enviado al proveedor'; end if;
  update requerimiento_detalle d
     set enviado_at = case when p_enviado then now() end, enviado_por = case when p_enviado then auth.uid() end
    from requerimiento r
   where r.id = d.requerimiento_id and d.id = any(p_detalles) and r.origen in ('almacen', 'area') and fn_tiene_local(r.local_id);
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.fn_marcar_enviados(uuid[], boolean) to authenticated;

notify pgrst, 'reload schema';
