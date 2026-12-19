-- =============================================================================
-- 125 · Las Flores: fideo cabello de ángel (P-00040), sillao 5 lt (P-00058) y bowl acero y vidrio (P-00152)
--       salen de la lista del Almacén 01
--  · Son del Almacén 02 (Cocina); figuraban en el 01 solo porque un traspaso de Umaru entró ahí por error.
--  · Cada uno se quita solo si en el 01 tiene stock 0 y está en el 02. Si no, se deja como está.
--  · No toca el stock del 02, las fichas, los movimientos ni el kardex.
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar.
-- =============================================================================
do $$
declare
  v_01 uuid := (select id from almacen where codigo = 'ALM-LF'); v_02 uuid := (select id from almacen where codigo = 'ALM2-LF');
  v_ids uuid[];
begin
  select array_agg(p.id) into v_ids from producto p
   where ((p.codigo = 'P-00040' and fn_normalizar(p.nombre) like '%fideo%cabello%') or (p.codigo = 'P-00058' and fn_normalizar(p.nombre) like '%sillao%')
          or (p.codigo = 'P-00152' and fn_normalizar(p.nombre) like '%bowl%'))
     and exists (select 1 from stock where producto_id = p.id and almacen_id = v_02)
     and exists (select 1 from producto_almacen where producto_id = p.id and almacen_id = v_02)
     and not exists (select 1 from stock where producto_id = p.id and almacen_id = v_01 and cantidad <> 0);
  delete from stock where almacen_id = v_01 and producto_id = any(v_ids);
  delete from producto_almacen where almacen_id = v_01 and producto_id = any(v_ids);
end $$;

-- Resultado: dónde figura hoy cada uno (debe salir solo el Almacén 02)
select p.codigo, p.nombre, a.nombre as almacen, round(coalesce(s.cantidad, 0), 2) as stock,
       case when a.codigo = 'ALM-LF' then 'SIGUE EN EL 01: tiene stock o no está en el 02' else 'OK' end as resultado
  from producto p
  join (select producto_id, almacen_id from producto_almacen union select producto_id, almacen_id from stock) x on x.producto_id = p.id
  join almacen a on a.id = x.almacen_id
  left join stock s on s.producto_id = p.id and s.almacen_id = a.id
 where p.codigo in ('P-00040', 'P-00058', 'P-00152')
 order by p.codigo, a.codigo;
