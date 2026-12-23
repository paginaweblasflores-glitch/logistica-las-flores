-- 152 · Los usuarios de las áreas y Compras llevan «Las Flores»: Salón → Salón Las Flores, Bar → Bar Las Flores…
-- Solo cambia el nombre con el que entran y el que se ve en su menú. Las contraseñas, permisos y datos no cambian,
-- ni los nombres de las áreas en las tablas (Bar, Cocina…). Se puede volver a ejecutar.
update public.usuario u set username = v.nombre || ' Las Flores', nombre = v.nombre || ' Las Flores'
  from (values ('Salón'), ('Bar'), ('Repostería'), ('Azafate'), ('Cocina'), ('Comedor'), ('Compras')) v(nombre)
 where u.rol in ('utensilios', 'pedidos_area', 'compras_verduras') and public.fn_normalizar(u.username) = public.fn_normalizar(v.nombre);

-- Resultado: 7 usuarios, todos con «Las Flores»
select u.username as usuario, u.nombre, u.rol, u.activo, a.nombre as area
  from public.usuario u left join public.pd_area a on a.usuario_id = u.id
 where u.rol in ('utensilios', 'pedidos_area', 'compras_verduras') order by a.orden nulls last, u.username;
