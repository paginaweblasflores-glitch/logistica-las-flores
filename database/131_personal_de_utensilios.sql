-- =============================================================================
-- 131 · Utensilios: una sola lista de PERSONAL para todas las áreas (Logística y los jefes la mantienen)
--  · Antes cada área tenía su propia lista de colaboradores (se iba llenando al registrar roturas).
--    Ahora es una lista común: los nombres repetidos entre áreas pasan a ser una sola persona, con sus roturas.
--  · Logística y cualquier jefe de área pueden agregar o quitar personas. Quitar = deja de salir en la lista;
--    sus roturas y descuentos ya registrados se conservan.
--  · Al registrar una rotura se elige de esta lista (si se escribe un nombre nuevo, se agrega a la lista).
--  · La carga inicial de los 57 nombres va aparte: 131b_carga_personal.local.sql (datos personales, no se sube).
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar.
-- =============================================================================
alter table public.utensilio_colaborador alter column area_id drop not null;

-- los repetidos (mismo nombre en varias áreas) quedan en uno solo, con todas sus roturas
do $$
declare r record;
begin
  for r in select upper(trim(nombre)) as n, (array_agg(id order by activo desc, id))[1] as queda
             from utensilio_colaborador group by upper(trim(nombre)) having count(*) > 1 loop
    insert into utensilio_rotura_colaborador (rotura_id, colaborador_id)
    select rc.rotura_id, r.queda from utensilio_rotura_colaborador rc join utensilio_colaborador c on c.id = rc.colaborador_id
     where upper(trim(c.nombre)) = r.n and c.id <> r.queda
    on conflict do nothing;
    delete from utensilio_rotura_colaborador rc using utensilio_colaborador c
     where c.id = rc.colaborador_id and upper(trim(c.nombre)) = r.n and c.id <> r.queda;
    update utensilio_colaborador set activo = true where id = r.queda and exists
      (select 1 from utensilio_colaborador x where upper(trim(x.nombre)) = r.n and x.activo);
    delete from utensilio_colaborador where upper(trim(nombre)) = r.n and id <> r.queda;
  end loop;
end $$;
update utensilio_colaborador set area_id = null, nombre = upper(regexp_replace(trim(nombre), '\s+', ' ', 'g'));
drop index if exists public.ux_utensilio_colaborador;
create unique index if not exists ux_utensilio_personal on public.utensilio_colaborador (upper(nombre));

-- la lista la ven Logística y los jefes de área
drop policy if exists p_leer on public.utensilio_colaborador;
create policy p_leer on public.utensilio_colaborador for select to authenticated
  using (public.fn_ut_es_logistica() or public.fn_ut_mi_area() is not null);

-- agregar (o volver a activar) y quitar
create or replace function public.fn_ut_agregar_personal(p_nombre text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_n text := upper(regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g')); v_id uuid;
begin
  if not (fn_ut_es_logistica() or fn_ut_mi_area() is not null) then raise exception 'Solo Logística o un jefe de área agrega personal.'; end if;
  if v_n = '' then raise exception 'Escriba los apellidos y nombres.'; end if;
  if exists (select 1 from utensilio_colaborador where upper(nombre) = v_n and activo) then raise exception '% ya está en la lista.', v_n; end if;
  insert into utensilio_colaborador (nombre) values (v_n)
  on conflict (upper(nombre)) do update set activo = true
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.fn_ut_quitar_personal(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (fn_ut_es_logistica() or fn_ut_mi_area() is not null) then raise exception 'Solo Logística o un jefe de área quita personal.'; end if;
  update utensilio_colaborador set activo = false where id = p_id and activo;
  if not found then raise exception 'Esa persona ya no está en la lista.'; end if;
end $$;

-- Rotura: los nombres se toman de la lista común (uno nuevo se agrega a ella)
create or replace function public.fn_ut_registrar_rotura(
  p_utensilio uuid, p_fecha date, p_cantidad integer, p_colaboradores text[], p_reconocida boolean,
  p_observacion text default null, p_foto text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_u utensilio%rowtype; v_id uuid; v_col uuid; v_nom text; v_nombres text[];
begin
  select * into v_u from utensilio where id = p_utensilio and activo for update;
  if v_u.id is null then raise exception 'Utensilio no encontrado.'; end if;
  if v_u.area_id is distinct from fn_ut_mi_area() then raise exception 'Solo el jefe del área registra sus roturas.'; end if;
  if p_fecha is null or p_fecha > fn_ut_hoy() then raise exception 'La fecha no puede ser futura.'; end if;
  if not fn_ut_mes_abierto(p_fecha) then raise exception 'Ese mes ya está cerrado: solo se registran roturas del mes actual.'; end if;
  if p_cantidad is null or p_cantidad <= 0 then raise exception 'La cantidad debe ser mayor a cero.'; end if;
  if v_u.contado_at is null then raise exception 'Primero escriba la cantidad de %: sin ella no se puede descontar.', v_u.nombre; end if;
  if p_cantidad > v_u.stock then raise exception 'Solo hay % de %.', v_u.stock, v_u.nombre; end if;
  select array_agg(distinct upper(regexp_replace(trim(n), '\s+', ' ', 'g'))) into v_nombres from unnest(p_colaboradores) n where nullif(trim(n), '') is not null;
  if coalesce(array_length(v_nombres, 1), 0) = 0 then raise exception 'Marque quién o quiénes estuvieron involucrados.'; end if;
  if p_reconocida and array_length(v_nombres, 1) <> 1 then raise exception 'Si alguien reconoce la rotura, marque solo a esa persona.'; end if;

  insert into utensilio_rotura (area_id, utensilio_id, fecha, cantidad, costo, reconocida, observacion, foto)
  values (v_u.area_id, v_u.id, p_fecha, p_cantidad, v_u.costo, coalesce(p_reconocida, false), nullif(trim(p_observacion), ''), p_foto)
  returning id into v_id;
  foreach v_nom in array v_nombres loop
    insert into utensilio_colaborador (nombre) values (v_nom)
    on conflict (upper(nombre)) do update set activo = true
    returning id into v_col;
    insert into utensilio_rotura_colaborador (rotura_id, colaborador_id) values (v_id, v_col);
  end loop;
  update utensilio set stock = stock - p_cantidad where id = v_u.id;
  return jsonb_build_object('id', v_id, 'nombre', v_u.nombre, 'cantidad', p_cantidad, 'queda', v_u.stock - p_cantidad);
end $$;

grant execute on function public.fn_ut_agregar_personal(text), public.fn_ut_quitar_personal(uuid) to authenticated;
notify pgrst, 'reload schema';

select count(*) filter (where activo) as personal_en_la_lista from public.utensilio_colaborador;
