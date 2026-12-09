-- =============================================================================
-- 109 · Usuarios de las áreas con solo la primera letra en mayúscula (como los demás usuarios)
--   SALON → Salón · BAR → Bar · REPOSTERIA → Repostería · AZAFATE → Azafate · COCINA → Cocina
-- Al entrar se puede escribir con o sin tilde y en mayúsculas o minúsculas (el sistema lo reconoce igual).
-- Las contraseñas no cambian. Requiere la 108. Es reejecutable.
-- =============================================================================
update public.usuario u set username = v.nuevo
from (values ('SALON', 'Salón'), ('BAR', 'Bar'), ('REPOSTERIA', 'Repostería'), ('AZAFATE', 'Azafate'), ('COCINA', 'Cocina')) v(viejo, nuevo)
where u.rol = 'utensilios' and public.fn_normalizar(u.username) = public.fn_normalizar(v.viejo);

-- Verificación: Salón, Bar, Repostería, Azafate, Cocina
select a.nombre as area, u.username from public.utensilio_area a left join public.usuario u on u.id = a.usuario_id order by a.orden;
