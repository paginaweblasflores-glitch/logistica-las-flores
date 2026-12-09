-- =============================================================================
-- 111 · El usuario compartido «Jefe de Area» pasa a llamarse «Requerimientos»
-- Solo sirve para pedir requerimientos (el personal rota); ya no se confunde con los usuarios de cada área
-- (Salón, Bar, Repostería, Azafate, Cocina). La contraseña no cambia. Es reejecutable.
-- =============================================================================
update public.usuario set username = 'Requerimientos', nombre = 'Requerimientos'
where rol = 'jefe_area' and public.fn_normalizar(username) in (public.fn_normalizar('Jefe de Area'), 'requerimientos');

-- Verificación: debe salir «Requerimientos»
select username, nombre, rol, activo from public.usuario where rol = 'jefe_area';
