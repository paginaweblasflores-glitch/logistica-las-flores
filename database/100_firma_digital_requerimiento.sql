-- =============================================================================
-- 100 · Requerimiento de área: «Firmar» con un clic (en lugar de subir la foto de la firma)
--
-- firmado_at: cuándo firmó quien solicita. En la hoja sale el sello verde «Firmado por NOMBRE · fecha», igual al de
-- la aprobación. Las fotos de firma ya guardadas (firma_solicitante) se siguen viendo.
-- =============================================================================

alter table public.requerimiento add column if not exists firmado_at timestamptz;

notify pgrst, 'reload schema';

-- Los requerimientos de ÁREA que hay (solo lectura): para ver cuál es el de prueba y cuál el real
select r.numero, l.nombre as negocio, a.nombre as area, r.solicitante, r.estado,
       to_char(r.created_at at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI') as creado,
       (select string_agg(d.descripcion, ', ') from requerimiento_detalle d where d.requerimiento_id = r.id) as bienes,
       (select count(*) from cotizacion c where c.requerimiento_id = r.id) as cotizaciones,
       (select count(*) from compra c where c.requerimiento_id = r.id) as compras
from requerimiento r join local l on l.id = r.local_id left join area a on a.id = r.area_id
where r.origen = 'area' order by r.created_at;
