-- =============================================================================
-- 114 · Las Flores, Almacén 02: 36 productos nuevos (especias, frutos secos y otros), con stock 0
--
-- · Casi todos en KILOGRAMO (KG). El aceite de ajonjolí en LITRO y el café Altomayo en BOLSA.
-- · Entran por compra en kilos y pueden salir en kilos (0.5 = medio kilo) o en GRAMOS: en la salida se elige
--   «Gramo» y el sistema convierte solo (250 g → 0.25 kg). No hace falta nada más en la ficha.
-- · Sin stock y sin historial: el stock sube con la primera compra o entrada.
-- · Si un producto con el mismo nombre ya está en el catálogo de Las Flores, solo se agrega al Almacén 02
--   (no se duplica); si solo existe en Umaru, Las Flores recibe su copia (mismo código maestro).
-- · Se puede volver a ejecutar: no duplica.
-- =============================================================================
do $$
declare
  v_lf uuid; v_alm2 uuid; v_id uuid; r record; o record;
  n_ya int := 0; n_agregados int := 0; n_copias int := 0; n_nuevos int := 0;
begin
  select id into v_lf from local where codigo = 'LF';
  select id into v_alm2 from almacen where codigo = 'ALM2-LF';
  if v_lf is null or v_alm2 is null then raise exception 'No se encontró Las Flores o su Almacén 02. No se cambió nada'; end if;

  create temp table _nuevos (n int, nombre text, unidad text, categoria text, marca text) on commit drop;
  insert into _nuevos values
    ( 1, 'CANELA MOLIDA X KG',          'KG', 'Abarrotes', null),
    ( 2, 'ANÍS ESTRELLADO X KG',        'KG', 'Abarrotes', null),
    ( 3, 'CLAVO DE OLOR X KG',          'KG', 'Abarrotes', null),
    ( 4, 'PIMIENTA CHAPA X KG',         'KG', 'Abarrotes', null),
    ( 5, 'PIMIENTA NEGRA X KG',         'KG', 'Abarrotes', null),
    ( 6, 'ANÍS X KG',                   'KG', 'Abarrotes', null),
    ( 7, 'PIMIENTA X KG',               'KG', 'Abarrotes', null),
    ( 8, 'COMINO X KG',                 'KG', 'Abarrotes', null),
    ( 9, 'CANELA ENTERA X KG',          'KG', 'Abarrotes', null),
    (10, 'ANÍS PEQUEÑO X KG',           'KG', 'Abarrotes', null),
    (11, 'ANÍS ESTRELLA X KG',          'KG', 'Abarrotes', null),
    (12, 'KION MOLIDO X KG',            'KG', 'Abarrotes', null),
    (13, 'AJO EN POLVO X KG',           'KG', 'Abarrotes', null),
    (14, 'CEBOLLA EN POLVO X KG',       'KG', 'Abarrotes', null),
    (15, 'ORÉGANO SECO X KG',           'KG', 'Abarrotes', null),
    (16, 'LAUREL X KG',                 'KG', 'Abarrotes', null),
    (17, 'HONGOS X KG',                 'KG', 'Abarrotes', null),
    (18, 'HARINA X KG',                 'KG', 'Abarrotes', null),
    (19, 'CHUÑO INGLÉS X KG',           'KG', 'Abarrotes', null),
    (20, 'PECANAS X KG',                'KG', 'Abarrotes', null),
    (21, 'NUEZ X KG',                   'KG', 'Abarrotes', null),
    (22, 'CHANCACA X KG',               'KG', 'Abarrotes', null),
    (23, 'ACEITE DE AJONJOLÍ X LT',     'L',  'Abarrotes', null),
    (24, 'CAFÉ INSTANTÁNEO ALTOMAYO',   'BOL', 'Infusiones y café', 'ALTOMAYO'),
    (25, 'PISTACHO X KG',               'KG', 'Abarrotes', null),
    (26, 'PASAS BEBÉ BLANCO X KG',      'KG', 'Abarrotes', null),
    (27, 'CANELA CHINA MOLIDA X KG',    'KG', 'Abarrotes', null),
    (28, 'DOÑA GUSTA CARNE X KG',       'KG', 'Abarrotes', null),
    (29, 'AJINOMOTO X KG',              'KG', 'Abarrotes', null),
    (30, 'PIMIENTA BLANCA X KG',        'KG', 'Abarrotes', null),
    (31, 'PALILLO MOLIDO X KG',         'KG', 'Abarrotes', null),
    (32, 'PANLOS X KG',                 'KG', 'Abarrotes', null),
    (33, 'HOJUELA DE QUINUA X KG',      'KG', 'Abarrotes', null),
    (34, 'AJÍ PANCA PELADO X KG',       'KG', 'Abarrotes', null),
    (35, 'PASAS DE ARÁNDANO X KG',      'KG', 'Abarrotes', null),
    (36, 'HOJA DE COCA X KG',           'KG', 'Abarrotes', null);

  for r in select * from _nuevos order by n loop
    -- ¿ya está en el Almacén 02? no se toca
    if exists (select 1 from producto p join producto_almacen pa on pa.producto_id = p.id and pa.almacen_id = v_alm2
                where fn_normalizar(p.nombre) = fn_normalizar(r.nombre)) then
      n_ya := n_ya + 1; continue;
    end if;
    -- ¿ya está en el catálogo de Las Flores (otro almacén)? se agrega al 02, no se duplica
    select p.id into v_id from producto p join producto_local pl on pl.producto_id = p.id and pl.local_id = v_lf
     where fn_normalizar(p.nombre) = fn_normalizar(r.nombre) order by p.activo desc, p.created_at limit 1;
    if v_id is not null then
      n_agregados := n_agregados + 1;
    else
      -- solo existe en Umaru: Las Flores recibe su copia con el mismo código maestro
      select p.* into o from producto p join producto_local pl on pl.producto_id = p.id
        join local l on l.id = pl.local_id and l.codigo = 'UM'
       where fn_normalizar(p.nombre) = fn_normalizar(r.nombre) limit 1;
      if o.id is not null then
        insert into producto (codigo, nombre, tipo, categoria_id, unidad_id, marca, presentacion, es_perecible, controla_lote,
                              costo_referencia, maestro_id, presentacion_id, presentacion_cantidad)
        values ('P-' || lpad(fn_siguiente_numero('PROD')::text, 5, '0'), r.nombre, o.tipo, o.categoria_id, o.unidad_id, o.marca,
                o.presentacion, o.es_perecible, true, 0, o.maestro_id, o.presentacion_id, o.presentacion_cantidad)
        returning id into v_id;
        n_copias := n_copias + 1;
      else
        insert into producto (codigo, nombre, tipo, categoria_id, unidad_id, marca, controla_lote, costo_referencia)
        values ('P-' || lpad(fn_siguiente_numero('PROD')::text, 5, '0'), r.nombre, 'insumo',
                coalesce((select id from categoria where nombre = r.categoria and padre_id is null limit 1),
                         (select id from categoria where nombre = 'Abarrotes' and padre_id is null limit 1)),
                (select id from unidad_medida where codigo = r.unidad), r.marca, true, 0)
        returning id into v_id;
        n_nuevos := n_nuevos + 1;
      end if;
      o := null;
      insert into producto_local (producto_id, local_id) values (v_id, v_lf) on conflict do nothing;
    end if;
    -- en el Almacén 02 (su código de almacén lo pone la base, en el orden de la lista), sin stock
    insert into producto_almacen (producto_id, almacen_id, stock_minimo) values (v_id, v_alm2, 0)
    on conflict (producto_id, almacen_id) do nothing;
    v_id := null;
  end loop;
  raise notice 'Almacén 02 — Las Flores: % nuevos, % ya estaban en Las Flores (agregados al 02), % copiados de Umaru, % ya estaban en el 02',
    n_nuevos, n_agregados, n_copias, n_ya;
end $$;

-- Verificación: los 36 en el Almacén 02, con su código, unidad y stock (debe ser 0)
select pa.codigo as cod, p.nombre, u.codigo as unidad, c.nombre as categoria, coalesce(s.cantidad, 0) as stock
from producto p
join producto_almacen pa on pa.producto_id = p.id and pa.almacen_id = (select id from almacen where codigo = 'ALM2-LF')
join unidad_medida u on u.id = p.unidad_id
left join categoria c on c.id = p.categoria_id
left join stock s on s.producto_id = p.id and s.almacen_id = pa.almacen_id
where fn_normalizar(p.nombre) in (select fn_normalizar(x) from unnest(array[
  'CANELA MOLIDA X KG','ANÍS ESTRELLADO X KG','CLAVO DE OLOR X KG','PIMIENTA CHAPA X KG','PIMIENTA NEGRA X KG','ANÍS X KG',
  'PIMIENTA X KG','COMINO X KG','CANELA ENTERA X KG','ANÍS PEQUEÑO X KG','ANÍS ESTRELLA X KG','KION MOLIDO X KG','AJO EN POLVO X KG',
  'CEBOLLA EN POLVO X KG','ORÉGANO SECO X KG','LAUREL X KG','HONGOS X KG','HARINA X KG','CHUÑO INGLÉS X KG','PECANAS X KG','NUEZ X KG',
  'CHANCACA X KG','ACEITE DE AJONJOLÍ X LT','CAFÉ INSTANTÁNEO ALTOMAYO','PISTACHO X KG','PASAS BEBÉ BLANCO X KG',
  'CANELA CHINA MOLIDA X KG','DOÑA GUSTA CARNE X KG','AJINOMOTO X KG','PIMIENTA BLANCA X KG','PALILLO MOLIDO X KG','PANLOS X KG',
  'HOJUELA DE QUINUA X KG','AJÍ PANCA PELADO X KG','PASAS DE ARÁNDANO X KG','HOJA DE COCA X KG']) x)
order by pa.codigo;
