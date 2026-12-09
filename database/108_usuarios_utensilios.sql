-- =============================================================================
-- 108 · Usuarios de las 5 áreas para «Utensilios y roturas»
--
-- Un usuario por ÁREA (no por persona: los jefes rotan). Cada uno entra con el nombre de su área
-- (Salón, Bar, Repostería, Azafate, Cocina) y ve solo su área. El usuario «Jefe de Area» no cambia:
-- sigue solo para requerimientos.
--
-- Las contraseñas NO van en este archivo. Pasos:
--   1. Supabase → Authentication → Users → «Add user» → «Create new user», con «Auto Confirm User» marcado,
--      uno por área con estos correos:
--        salon@lasflores.local · bar@lasflores.local · reposteria@lasflores.local
--        azafate@lasflores.local · cocina@lasflores.local
--      (la contraseña de cada uno está en credenciales-temporales.local.md, que no se sube a GitHub)
--   2. Ejecute este archivo. Si falta alguno, le dice cuál.
-- Requiere la 106. Es reejecutable.
-- =============================================================================
do $$
declare
  r record; v_uid uuid; v_lf uuid; v_faltan text[] := '{}';
begin
  if not exists (select 1 from public.rol where codigo = 'utensilios') then
    raise exception 'Primero ejecute 106_utensilios_y_roturas.sql.';
  end if;
  select id into v_lf from public.local where codigo = 'LF';
  for r in select * from (values
      ('salon',      'Salón',      'Área Salón',      'Salón'),
      ('bar',        'Bar',        'Área Bar',        'Bar'),
      ('reposteria', 'Repostería', 'Área Repostería', 'Repostería'),
      ('azafate',    'Azafate',    'Área Azafate',    'Azafate'),
      ('cocina',     'Cocina',     'Área Cocina',     'Cocina')
    ) t(correo, username, nombre, area)
  loop
    select id into v_uid from auth.users where lower(trim(email)) = r.correo || '@lasflores.local';
    if v_uid is null then
      v_faltan := v_faltan || (r.correo || '@lasflores.local');
      continue;
    end if;
    insert into public.usuario (id, username, nombre, rol, todos_locales)
    values (v_uid, r.username, r.nombre, 'utensilios', false)
    on conflict (id) do update set username = excluded.username, nombre = excluded.nombre, rol = 'utensilios',
                                   todos_locales = false, activo = true;
    insert into public.usuario_local (usuario_id, local_id) values (v_uid, v_lf) on conflict do nothing;
    update public.utensilio_area set usuario_id = v_uid where local_id = v_lf and nombre = r.area;
  end loop;
  if array_length(v_faltan, 1) > 0 then
    raise exception 'Faltan crear en Authentication → Users: %', array_to_string(v_faltan, ', ');
  end if;
end $$;

-- Verificación: cada área con su usuario
select a.nombre as area, u.username, u.nombre, u.rol, u.activo
from public.utensilio_area a left join public.usuario u on u.id = a.usuario_id
order by a.orden;
