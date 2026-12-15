-- =============================================================================
-- 115 · Las Flores, Almacén 02: se quitan 4 de los productos creados en la 114 (repetidos)
--   · ACEITE DE AJONJOLÍ X LT  → ya existía «ACEITE DE AJONJOLI X 1 LT MEDIO»
--   · PIMIENTA BLANCA X KG     → ya existía «PIMIENTO BLANCO KL»
--   · ANÍS ESTRELLA X KG       → es el mismo que «ANÍS ESTRELLADO X KG» (se queda ese)
--   · ANÍS X KG                → se queda «ANÍS PEQUEÑO X KG»
-- Solo se borran si son los de la 114 (creados desde el 14/12/2026, en el Almacén 02) y siguen sin ningún
-- movimiento. Los productos antiguos no se tocan. Se puede volver a ejecutar.
-- =============================================================================
do $$
declare r record; n int := 0;
begin
  for r in
    select p.id, p.nombre from producto p
    join producto_almacen pa on pa.producto_id = p.id and pa.almacen_id = (select id from almacen where codigo = 'ALM2-LF')
    where fn_normalizar(p.nombre) in (fn_normalizar('ACEITE DE AJONJOLÍ X LT'), fn_normalizar('PIMIENTA BLANCA X KG'),
                                      fn_normalizar('ANÍS ESTRELLA X KG'), fn_normalizar('ANÍS X KG'))
      and p.created_at >= '2026-12-14'
  loop
    if fn_producto_tiene_historial(r.id) then
      raise notice '«%» ya tiene movimientos: no se borra', r.nombre;
      continue;
    end if;
    delete from producto_almacen where producto_id = r.id;
    delete from stock where producto_id = r.id;
    delete from producto_local where producto_id = r.id;
    delete from producto where id = r.id;
    n := n + 1;
    raise notice 'Borrado: %', r.nombre;
  end loop;
  raise notice 'Productos borrados: % (deben ser 4)', n;
end $$;

-- Verificación: productos nuevos que quedan en el Almacén 02 (deben ser 32)
select count(*) as quedan from producto p
join producto_almacen pa on pa.producto_id = p.id and pa.almacen_id = (select id from almacen where codigo = 'ALM2-LF')
where p.created_at >= '2026-12-14';
