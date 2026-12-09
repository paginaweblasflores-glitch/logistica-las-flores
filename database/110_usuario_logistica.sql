-- =============================================================================
-- 110 · El usuario «Logística Las Flores» pasa a llamarse solo «Logística»
-- (es Logística de ambos negocios). La contraseña no cambia. Es reejecutable.
-- =============================================================================
update public.usuario set username = 'Logística'
where public.fn_normalizar(username) = public.fn_normalizar('Logística Las Flores');

-- Verificación: debe salir «Logística»
select username, nombre, rol from public.usuario where public.fn_normalizar(username) like 'logistica%';
