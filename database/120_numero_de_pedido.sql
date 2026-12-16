-- =============================================================================
-- 120 · Número de pedido en la imagen del requerimiento del almacén
-- Cada vez que Logística descarga (o comparte) la imagen «PEDIDO» con los productos marcados, el sistema le da
-- un número correlativo por negocio y año (PED-LF-2026-0001) que sale en la imagen. Los productos quedan como
-- «Enviado» con ese número. Si en el celular se cierra el menú de compartir sin enviar, el número se descarta
-- (y se reutiliza si era el último). Es reejecutable.
-- =============================================================================
create table if not exists public.pedido_envio (
  id          uuid primary key default gen_random_uuid(),
  numero      text not null unique,
  local_id    uuid not null references public.local(id),
  created_at  timestamptz not null default now(),
  created_by  uuid references auth.users(id) default auth.uid()
);
alter table public.pedido_envio enable row level security;
drop policy if exists p_leer on public.pedido_envio;
create policy p_leer on public.pedido_envio for select to authenticated using ((select fn_puede('requerimientos', 'leer')) and fn_tiene_local(local_id));

alter table public.requerimiento_detalle add column if not exists pedido_id uuid references public.pedido_envio(id) on delete set null;

-- Da el número y marca los productos como enviados con él
create or replace function public.fn_pedido_crear(p_detalles uuid[]) returns text
language plpgsql security definer set search_path = public as $$
declare v_local uuid; v_n int; v_cod text; v_anio text := to_char(now() at time zone 'America/Lima', 'YYYY'); v_num text; v_id uuid;
begin
  if not fn_puede('requerimientos', 'aprobar') then raise exception 'Solo Logística envía los pedidos'; end if;
  select min(r.local_id::text)::uuid into v_local
    from requerimiento_detalle d join requerimiento r on r.id = d.requerimiento_id
   where d.id = any(p_detalles) and r.origen in ('almacen', 'area');
  if v_local is null then raise exception 'No hay productos marcados.'; end if;
  if not fn_tiene_local(v_local) then raise exception 'No tiene acceso a ese negocio'; end if;
  select codigo into v_cod from local where id = v_local;
  v_n := fn_siguiente_numero('PED-' || v_cod || '-' || v_anio);
  v_num := 'PED-' || v_cod || '-' || v_anio || '-' || lpad(v_n::text, 4, '0');
  insert into pedido_envio(numero, local_id) values (v_num, v_local) returning id into v_id;
  update requerimiento_detalle d set enviado_at = now(), enviado_por = auth.uid(), pedido_id = v_id
    from requerimiento r
   where r.id = d.requerimiento_id and d.id = any(p_detalles) and r.local_id = v_local and r.origen in ('almacen', 'area');
  return v_num;
end $$;
grant execute on function public.fn_pedido_crear(uuid[]) to authenticated;

-- No se llegó a enviar (se cerró el menú de compartir): se quita la marca y, si era el último, el número vuelve
create or replace function public.fn_pedido_descartar(p_numero text) returns void
language plpgsql security definer set search_path = public as $$
declare v_p pedido_envio; v_serie text := regexp_replace(p_numero, '-\d+$', '');
begin
  if not fn_puede('requerimientos', 'aprobar') then raise exception 'Solo Logística envía los pedidos'; end if;
  select * into v_p from pedido_envio where numero = p_numero;
  if not found or not fn_tiene_local(v_p.local_id) then return; end if;
  update requerimiento_detalle set enviado_at = null, enviado_por = null, pedido_id = null where pedido_id = v_p.id;
  delete from pedido_envio where id = v_p.id;
  update correlativo set ultimo = ultimo - 1
   where serie = v_serie and ultimo = substring(p_numero from '(\d+)$')::int;
end $$;
grant execute on function public.fn_pedido_descartar(text) to authenticated;

-- «Quitar enviado» también le quita el número de pedido
create or replace function public.fn_marcar_enviados(p_detalles uuid[], p_enviado boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not fn_puede('requerimientos', 'aprobar') then raise exception 'Solo Logística marca lo enviado al proveedor'; end if;
  update requerimiento_detalle d
     set enviado_at = case when p_enviado then now() end, enviado_por = case when p_enviado then auth.uid() end,
         pedido_id = case when p_enviado then d.pedido_id end
    from requerimiento r
   where r.id = d.requerimiento_id and d.id = any(p_detalles) and r.origen in ('almacen', 'area') and fn_tiene_local(r.local_id);
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.fn_marcar_enviados(uuid[], boolean) to authenticated;

notify pgrst, 'reload schema';
