-- =============================================================================
-- 139 · Calendario: el tipo de actividad se elige o se escribe; lo escrito queda en la lista para la próxima vez
--  · Los 6 tipos que ya había pasan a una tabla, con los mismos colores. Las actividades no cambian.
--  · Cada tipo nuevo toma el siguiente color libre. Si ya existe (aunque cambien tildes o mayúsculas), se usa ese.
-- Ejecutar una vez en Supabase → SQL Editor (después de la 138). Se puede volver a ejecutar.
-- =============================================================================
create table if not exists public.calendario_tipo (
  codigo     text primary key default gen_random_uuid()::text,
  nombre     text not null check (btrim(nombre) <> ''),
  color      text not null,
  orden      integer not null default 100,
  created_at timestamptz not null default now()
);
create unique index if not exists ux_calendario_tipo_nombre on public.calendario_tipo (public.fn_normalizar(nombre));
insert into public.calendario_tipo (codigo, nombre, color, orden) values
  ('mensual', 'Información mensual', 'verde', 1), ('almacen_lf', 'Almacén Las Flores', 'plomo', 2), ('almacen_um', 'Almacén Umaru', 'morado', 3),
  ('carnes', 'Carnes', 'dorado', 4), ('cafetines', 'Cafetines y cajas', 'celeste', 5), ('otro', 'Otra actividad', 'rojo', 6)
on conflict do nothing;

alter table public.calendario_tipo enable row level security;
drop policy if exists p_leer on public.calendario_tipo;
create policy p_leer on public.calendario_tipo for select to authenticated using ((select public.fn_puede('calendario', 'leer')));
grant select on public.calendario_tipo to authenticated;

-- el tipo de cada actividad sale de la tabla (antes era una lista fija)
alter table public.calendario_actividad drop constraint if exists calendario_actividad_tipo_check;
alter table public.calendario_actividad drop constraint if exists calendario_actividad_tipo_fkey;
alter table public.calendario_actividad add constraint calendario_actividad_tipo_fkey foreign key (tipo) references public.calendario_tipo(codigo);

-- devuelve el tipo con ese nombre; si no existe, lo agrega
create or replace function public.fn_calendario_tipo(p_nombre text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_n text := regexp_replace(btrim(coalesce(p_nombre, '')), '\s+', ' ', 'g'); v_cod text;
  c_colores constant text[] := array['turquesa', 'rosa', 'azul', 'cafe', 'fucsia', 'esmeralda'];
begin
  if not fn_puede('calendario', 'escribir') then raise exception 'Solo Logística modifica el calendario.'; end if;
  if v_n = '' then raise exception 'Elija o escriba el tipo.'; end if;
  if length(v_n) > 40 then raise exception 'El tipo es muy largo (máximo 40 letras).'; end if;
  select codigo into v_cod from calendario_tipo where fn_normalizar(nombre) = fn_normalizar(v_n);
  if v_cod is null then
    insert into calendario_tipo (nombre, color)
    values (upper(left(v_n, 1)) || substr(v_n, 2), c_colores[1 + (select count(*) from calendario_tipo where orden = 100)::int % cardinality(c_colores)])
    returning codigo into v_cod;
  end if;
  return v_cod;
end $$;
revoke execute on function public.fn_calendario_tipo(text) from public, anon;
grant execute on function public.fn_calendario_tipo(text) to authenticated;
notify pgrst, 'reload schema';

-- Resultado: los 6 tipos con sus actividades
select t.nombre, t.color, count(a.id) as actividades from public.calendario_tipo t left join public.calendario_actividad a on a.tipo = t.codigo
 group by t.codigo order by t.orden, t.created_at;
