-- =============================================================================
-- 136 · Repostería: stock del inventario «reposteria-panaderia.pdf» (doc/utincilio, 21/12/2026)
--  · La lista del PDF es la misma ya cargada (181 utensilios; el PDF repite «Colador acero inox malla fina» y
--    «Sartén inducción 24 cm Record»: se suman). Se pone el stock de cada uno; los que el PDF deja sin cantidad
--    (Olla 20 L y Selladora al vacío) quedan como están.
--  · Lo que esté en el sistema y no en el PDF se da de baja (no se borra: sus roturas se conservan).
--  · Lo del PDF que no esté activo en el sistema se vuelve a activar (o se agrega).
--  · El cambio de stock queda como «ajuste» (no como conteo) con lo que había antes.
-- Ejecutar una vez en Supabase → SQL Editor. Se puede volver a ejecutar.
-- =============================================================================
do $$
declare v_area uuid; v_aj uuid; r record; v_id uuid;
begin
  select id into v_area from utensilio_area where nombre = 'Repostería';
  if v_area is null then raise exception 'No existe el área Repostería.'; end if;

  create temp table pdf (nombre text, especificacion text, marca text, ubicacion text, stock integer) on commit drop;
  insert into pdf values
  ('COCINA DE INDUCCIÓN', 'COLOR NEGRO', 'RENA WARE', 'PASTELERÍA', 1),
  ('COCINA DE INDUCCIÓN', 'NEGRO', 'RECORD', 'PANADERÍA', 2),
  ('GRAMERA DIGITAL PEQUEÑA', 'COLOR PLATEADO', null, 'PASTELERÍA', 1),
  ('MINI SOPLETE', 'DORADO', 'AT/600', 'PASTELERÍA', 1),
  ('SOPLETE DE BUTANO', 'PLATEADO NEGRO', 'THORCH OL/600', 'PASTELERÍA', 1),
  ('PLATO RECTANGULAR DARBUT', 'CON BORDE NEGRO', 'L Y Q', 'PASTELERÍA', 11),
  ('PLATO CAFE CAPUCCINO 16.3 CM ARTISAN AZUL', 'VARIOS COLORES', 'CORONA', 'PASTELERÍA', 27),
  ('PLATO SOMBRERO', 'BLANCO', 'CORONA', 'PASTELERÍA', 12),
  ('PLATO SOMBRERO', 'PORCELANA VARIOS COLORES', 'CORONA', 'PASTELERÍA', 17),
  ('PLATO SOMBRERO PEQUEÑO', 'PORCELANA VARIOS COLORES', 'CORONA', 'PASTELERÍA', 3),
  ('ESPÁTULA REPOSTERA', 'SET 3 PIEZAS', null, 'PASTELERÍA', 1),
  ('ESPÁTULA REPOSTERA', 'SET 7 PIEZAS COLOR MARRÓN GUINDO', 'ARTITST PALETTE', 'PASTELERÍA', 1),
  ('ESPÁTULA REPOSTERA', 'ACERO INOX', 'TRAMONTINA', 'PASTELERÍA', 3),
  ('RAYADOR DE MANO', 'ACERO CON MANGO DE PLÁSTICO', 'TRAMONTINA', 'PASTELERÍA', 1),
  ('SACA CORCHO', null, null, 'PASTELERÍA', 1),
  ('CUCHARAS MEDIDORAS', 'SET DE 5 PIEZAS+1 DE UNA CUCHARADA', 'TRAMONTINA', 'PASTELERÍA', 1),
  ('SACA BOCADOS', 'BLANCO', 'TRAMONTINA', 'PASTELERÍA', 2),
  ('DESCORAZONADOR DE MANZANA', 'BLANCO', 'TRAMONTINA', 'PASTELERÍA', 1),
  ('PELADOR', 'CELESTE', 'SVA', 'PASTELERÍA', 1),
  ('PINZA DECORATIVA', 'ACERO INOX', null, 'PASTELERÍA', 2),
  ('PINZA PARA COCINA', 'ACERO INOX', null, 'PASTELERÍA', 1),
  ('ETIQUETADOR DE FECHA MANUAL', 'COLOR ROJO', 'ZHEGHONGSHENG', 'PASTELERÍA', 2),
  ('PELADOR', 'ACERO INOX', 'TRAMONTINA', 'PASTELERÍA', 1),
  ('CUCHARAS PARA POSTRE', 'ACERO INOX', 'FACUSA', 'PASTELERÍA', 24),
  ('ESPÁTULA CURVA', 'ACERO INOX CON MANGO BLANCO 27 CM', 'TRAMONTINA', 'PASTELERÍA', 2),
  ('ESPÁTULA PLANA', 'ACERO INOX 27 CM', 'TRAMONTINA', 'PASTELERÍA', 2),
  ('BROCHA DE SILICONA', '27 CM', 'TRAMONTINA', 'PASTELERÍA', 1),
  ('COLADOR', 'ACERO INOX MALLA FINA', null, 'PASTELERÍA', 2),
  ('DESPEPITADOR DE ACEITUNA', 'ACERO INOX', 'FACUSA', 'PASTELERÍA', 1),
  ('RASPAS DE PLÁSTICO', 'VERDE', null, 'PASTELERÍA', 1),
  ('QUEQUERAS', '14 CM', 'CORONA', 'PASTELERÍA', 2),
  ('QUEQUERAS', '8CM', null, 'PASTELERÍA', 28),
  ('RAYADOR', 'MULTIFUNCIONAL ACERO INOX DE 6 LADOS', null, 'PASTELERÍA', 1),
  ('SARTÉN', 'TEFLÓN, N°26', 'CRONO', 'PASTELERÍA', 1),
  ('MOLDE INDIVIDUAL DE CUP CAKE', null, null, 'PASTELERÍA', 6),
  ('TERMÓMETRO DE HORNO', null, null, 'PASTELERÍA', 2),
  ('MACHACADOR DE ALIMENTOS', null, 'TRAMONTINA', 'PASTELERÍA', 1),
  ('CUCHARON', 'ACERO INOX', 'TRAMONTINA', 'PASTELERÍA', 1),
  ('LICUADORA DE INMERSIÓN', 'ASPA METÁLICA, BATIDOR GLOBO, PICADOR DE 500 ML', 'OSTER', 'PASTELERÍA', 1),
  ('HUEVERA', '24 UNID', null, 'PASTELERÍA', 1),
  ('HUEVERA', '18UND', null, 'PASTELERÍA', 1),
  ('ESPÁTULA DE GOMA', '30 CM', 'TRAMONTINA', 'PASTELERÍA', 2),
  ('ESPÁTULA DE GOMA', '25 CM', null, 'PASTELERÍA', 1),
  ('JUEGO DE TAZAS MEDIDORAS', '4 PIEZAS', null, 'PASTELERÍA', 1),
  ('ESPÁTULA DE GOMA', null, 'FACUSA', 'PASTELERÍA', 3),
  ('ESPÁTULA DE GOMA', 'VERDES', null, 'PASTELERÍA', 2),
  ('BATIDOR GLOBO DE MANO', '43CM', 'TRAMONTINA', 'PASTELERÍA', 1),
  ('BATIDOR GLOBO DE MANO', '35 CM', 'TRAMONTINA', 'PASTELERÍA', 2),
  ('BATIDOR GLOBO DE MANO', '32 CM', null, 'PASTELERÍA', 3),
  ('CUCHARA PARA HELADO', null, null, 'PASTELERÍA', 2),
  ('RODILLO DE MADERA', '50 CM', null, 'PASTELERÍA', 1),
  ('BOWL DE PÍREX', '27 CM', 'MARINEX', 'PASTELERÍA', 2),
  ('JARRA DE PLÁSTICO', '1200ML', 'REY', 'PASTELERÍA', 1),
  ('JARRA DE PLÁSTICO', '500ML', 'REY', 'PASTELERÍA', 1),
  ('JARRA DE PLÁSTICO', '500ML', null, 'PASTELERÍA', 1),
  ('HIELERA', 'ACERO INOX, 1L', null, 'PASTELERÍA', 14),
  ('ESTUCHES CON UTENSILIOS', '2 MACHETES, 2 AFILADORES, 2 TIJERAS, 2 PICO DE LORO, 2 CUCHILLO SERRUCHO, 2 C. DESHUESADOR, 2 C. MULTIUSO, 2 C. FILETEADOR, 2 C. TRINCHANTE, 2 ESTUCHES SINTETICO.', 'CENTURY TRAMONTINA', 'PANADERÍA', 2),
  ('BAILARINA', 'ACERO INOX', null, 'PASTELERÍA', 1),
  ('REJILLA PASTELERA', '41 X 28', null, 'PASTELERÍA', 2),
  ('CILPAT', '60 X 40', null, 'PASTELERÍA', 4),
  ('HIELERA', 'ACERO INX, 11 CM DIÁMETRO', null, 'PASTELERÍA', 1),
  ('TERMÓMETRO DIGITAL PARA ALIMENTOS', null, 'TRAMONTINA', 'PASTELERÍA', 1),
  ('RASPAS', 'ACERO INOX, MANGO BLANCO', 'TRAMONTINA', 'PASTELERÍA', 2),
  ('RASPA', 'ACERO INOX', null, 'PASTELERÍA', 1),
  ('ABRELATAS', 'BLANCO', null, 'PASTELERÍA', 1),
  ('EXPRIMIDOR DE LIMÓN', 'BLANCO', null, 'PASTELERÍA', 1),
  ('CHUPONES', '200ML, PLÁSTICO', null, 'PASTELERÍA', 5),
  ('CUCHARON', 'COLOR NEGRO, PLÁSTICO', null, 'PASTELERÍA', 1),
  ('RALLADOR DE QUESO', 'ACERO INOX, MANGO NEGRO DE PLÁSTICO', 'TRAMONTINA', 'PASTELERÍA', 1),
  ('CUCHARON BOCONA', 'ACERO INOX, MANGO NEGRO DE PLÁSTICO', 'CHU JU', 'PASTELERÍA', 1),
  ('PERFORADOR', 'ROJO', 'ARTESCO', 'PASTELERÍA', 1),
  ('INFUSOR DE TÉ', 'ACERO INOX, OVALADO', null, 'PASTELERÍA', 4),
  ('MOLINILLO DE CONDIMENTOS', 'ACRÍLICO, TRANSPARENTE', null, 'PASTELERÍA', 1),
  ('MOLINILLO DE CONDIMENTOS', 'MADERA', null, 'PASTELERÍA', 1),
  ('BOQUILLAS/ DUYAS', 'DIFERENTES FORMAS, ACERO INOX', null, 'PASTELERÍA', 15),
  ('GRAMERA DIGITAL', null, 'TRUPER', 'PASTELERÍA', 1),
  ('GRAMERA DIGITAL', null, 'LIBANESA', 'PANADERÍA', 1),
  ('GUÍA DE ÁNGULO PARA AFILAR CUCHILLO', null, 'TRAMONTINA', 'PASTELERÍA', 1),
  ('TIJERA', 'CELESTE Y ROSADO', 'STAIN LESS', 'PASTELERÍA', 2),
  ('PINZA DE HIELO', 'ACERO INOX, 17 CM', null, 'PASTELERÍA', 1),
  ('PINZA DE HIELO', 'ACERO INOX, 13CM', null, 'PASTELERÍA', 1),
  ('ENCENDEDOR ELÉCTRICO', 'ROJO, RECARGABLE, MAS CABLE', null, 'PASTELERÍA', 1),
  ('BALDE', 'ACERO INOX', 'TRAMONTINA', 'PANADERÍA', 2),
  ('CESTO DE PAN', '23CM DIÁMETRO, CIRCULAR', null, 'PANADERÍA', 1),
  ('CESTO DE PAN', '22CM*18CM, OVALADO', null, 'PANADERÍA', 1),
  ('CESTAS DE PAN', '20CM*20CM, CUADRADO', null, 'PANADERÍA', 9),
  ('CESTAS DE PAN', '16CM*15CM, CUADRADO CON BORDES DE COLOR VERDE', null, 'PANADERÍA', 9),
  ('MOLDE PARA HORNEAR', '32CM*13CM, ANTIADHERENTE', 'PRESS', 'PASTELERÍA', 2),
  ('MOLDE PARA HORNEAR', '32CM*38CM, ANTIADHERENTE', 'PRESS', 'PASTELERÍA', 3),
  ('MOLDE PARA HORNEAR', '30CM*15CM, ANTIADHERENTE', null, 'PASTELERÍA', 2),
  ('MOLDE PARA HORNEAR', '38*26, ANTIADHERENTE', null, 'PASTELERÍA', 1),
  ('OLLA PARA COCINA DE INDUCCIÓN', '25CM DIÁMETRO, CON TAPA, ALTA', 'RENA WARE', 'PASTELERÍA', 1),
  ('OLLA PARA COCINA DE INDUCCIÓN', '25CM DIÁMETRO, CON TAPA, BAJA', 'RENA WARE', 'PASTELERÍA', 1),
  ('OLLA PARA COCINA DE INDUCCIÓN', '27CM DIÁMETRO, CON TAPA', 'RENA WARE', 'PASTELERÍA', 1),
  ('SARTEN PARA COCINA DE INDUCCIÓN', '38CM DIÁMETRO', 'RECORD', 'PASTELERÍA', 1),
  ('CACEROLA PARA COCINA DE INDUCCIÓN', '18CM, CON TAPA', 'RENA WARE', 'PASTELERÍA', 1),
  ('CACEROLA PARA COCINA DE INDUCCIÓN', '20CM DIÁMETRO', 'RECORD', 'PASTELERÍA', 1),
  ('SARTEN PARA COCINA DE INDUCCIÓN', '24CM DIÁMETRO', 'RECORD', 'PASTELERÍA', 2),
  ('CACEROLA PARA COCINA DE INDUCCIÓN', '17CM DIÁMETRO, CON TAPA', 'TRAMONTINA', 'PASTELERÍA', 1),
  ('OLLA', 'ACERO INOX, 20L, 38 CM DE DIÁMETRO, CON TAPA', null, 'PASTELERÍA', null),
  ('OLLA', 'ACERO INOX,31 CM DE DIÁMETRO', null, 'PASTELERÍA', 2),
  ('OLLA', 'ACERO INOX,29 CM DE DIÁMETRO', null, 'PASTELERÍA', 1),
  ('SARTEN', 'TEFLÓN, 37 CM DE DIÁMETRO', 'RECORD', 'PASTELERÍA', 1),
  ('TAPER CONSERVADOR', '1L, RECTANGULAR', 'REY', 'PANADERÍA', 1),
  ('TAPER CONSERVADOR', '1L', 'REY', 'PASTELERÍA', 7),
  ('TAPER CONSERVADOR', '2L', 'REY', 'PASTELERÍA Y PANADERÍA', 7),
  ('TAPER CONSERVADOR', '6.5 L', 'BASA', 'PASTELERÍA Y PANADERÍA', 11),
  ('TAPER CONSERVADOR', '6.8L', 'REY', 'PASTELERÍA Y PANADERÍA', 2),
  ('TAPER CONSERVADOR', '12L', 'BASA', 'PASTELERÍA Y PANADERÍA', 4),
  ('TAPER CONSERVADOR', '12L', 'REY', 'PASTELERÍA Y PANADERÍA', 2),
  ('TAPER CONSERVADOR', '15L', 'BASA', 'PASTELERÍA Y PANADERÍA', 3),
  ('TAPER CONSERVADOR', '8L', 'BASA', 'PASTELERÍA Y PANADERÍA', 3),
  ('TAPER CONSERVADOR', '15.7L', 'REY', 'PASTELERÍA Y PANADERÍA', 2),
  ('TAPER CONSERVADOR', '17.7L', 'REY', 'PASTELERÍA Y PANADERÍA', 2),
  ('TAPER CONSERVADOR', '21.3L', 'REY', 'PASTELERÍA Y PANADERÍA', 4),
  ('TAPER CONSERVADOR', '37.5L', 'REY', 'PASTELERÍA Y PANADERÍA', 1),
  ('TAPER CONSERVADOR', '35CM*24CM, SIN TAPA', null, 'PANADERÍA', 1),
  ('BANDEJA DE ACERO', 'ACERO INOX, 36CM DE DIÁMETRO', null, 'PASTELERÍA', 1),
  ('BANDEJA DE ACERO', 'ACERO INOX, 34CM DE DIÁMETRO', null, 'PASTELERÍA', 1),
  ('BANDEJA DE ACERO', 'ACERO INOX, 42CM DE DIÁMETRO', null, 'PASTELERÍA', 3),
  ('BANDEJA DE ACERO', 'ACERO INOX, 41 CM DE DIÁMETRO', null, 'PASTELERÍA', 1),
  ('BOLW', '17CM DIÁMETRO', null, 'PASTELERÍA', 4),
  ('BOLW', '18CM DIÁMETRO', null, 'PASTELERÍA', 1),
  ('BOLW', '20CM DIÁMETRO, DOS CON TAPA Y BASE DE SILICONA', null, 'PASTELERÍA', 3),
  ('BOLW', '24CM DIÁMETRO', null, 'PASTELERÍA', 2),
  ('BOLW', '26CM DIÁMETRO', null, 'PASTELERÍA', 2),
  ('BOLW', '28CM DIÁMETRO', null, 'PASTELERÍA', 1),
  ('BOLW', '32CM DIÁMETRO', null, 'PASTELERÍA', 2),
  ('BOLW', '36CM DIÁMETRO', null, 'PASTELERÍA', 2),
  ('BOLW', '42CM DIÁMETRO', null, 'PASTELERÍA', 1),
  ('BOLW', '38CM DIÁMETRO', null, 'PASTELERÍA', 2),
  ('BOLW', '39CM DIAMETRO', null, 'PASTELERÍA', 1),
  ('BOLW', '46CM DIÁMETRO', null, 'PASTELERÍA', 1),
  ('BOLW PERFORADO', '37CM DIÁMETRO', null, 'PASTELERÍA', 1),
  ('BOLW PERFORADO', '40CM DIÁMETRO, CON ASAS', null, 'PASTELERÍA', 1),
  ('BOLW PERFORADO', '46CM DIÁMETRO, CON ASAS', null, 'PASTELERÍA', 2),
  ('BATIDORA PLANETARIA', 'ROJO, BOLW CON ASAS, BATIDOR GLOBO,BATIDOR PLANO, GANCHO AMASADOR', '170727 OSTER', 'PASTELERÍA', 1),
  ('JARRA DE CERÁMICA', 'BLANCO, PEQUEÑO', null, 'PASTELERÍA', 10),
  ('DESHIDRATADOR', '10 REJILLAS', 'CDO-800 ILUMI', 'PANADERÍA', 1),
  ('ABATIDOR', '9 BANDEJAS', 'FRIULINOX', 'PANADERÍA', 1),
  ('REFRIGERADOR CON CONGELADOR', '4 PUERTAS, MODELO D474NF1', 'BORD', 'PASTELERÍA', 1),
  ('RONER', null, 'SAGEPOLYSCIENCE', 'PANADERÍA', 2),
  ('CONTENEDORES CON TAPA PARA COCCIÓN LENTA', '11L', null, 'PANADERÍA', 2),
  ('SELLADORA AL VACÍO', 'C312', 'LERICA', 'PANADERÍA', null),
  ('TABLAS NIVELADORAS PARA SELLADORA AL VACÍO', 'NEGRO CON INSTRUCCIONES', null, 'PANADERÍA', 2),
  ('MAQUINA DE HELADO', null, 'NEMOX', 'PANADERÍA', 1),
  ('COCINA DE 3 HORNILLAS', '150 X 64 X 85', null, 'PASTELERÍA', 1),
  ('BALÓN DE GAS', null, 'SOLGAS', 'PASTELERÍA', 2),
  ('HORNO CONVECTOR ELÉCTRICO', 'MÁS 6 BANDEJAS', 'VENTUS VHC-08A', 'PASTELERÍA', 1),
  ('HORNO ELECTRICO', '1 PLACA,1 BANDEJA PARA HORNER, BANDEJA DE MALLA, 1 REJILLA', 'OSTER', 'PASTELERÍA', 1),
  ('REFRIGERADORA', 'RI-359', 'INDURAMA', 'PANADERÍA', 1),
  ('REFRIGERADORA', '2 PUERTAS, MODELO SBS511NFI-M', 'BORD', 'PANADERÍA', 1),
  ('HORNO MICROONDAS', '42L, NEGRO, MODELO MS4296DIR', 'LG', 'PASTELERÍA', 1),
  ('MESA ACERO INOX', '3 NIVELES MAS REPISA DE 2 NIVELES, 2M*60CM*1.65CM', null, 'PASTELERÍA', 1),
  ('MESA ACERO INOX', '3 NIVELES, 180CM*55CM*90CM', null, 'PANADERÍA', 1),
  ('MESA ACERO INOX', '2 NIVELES, 160CM*80CM*90CM', null, 'PASTELERÍA', 1),
  ('MESA ACERO INOX', '2 NIVELES, 170CM*70CM*93CM', null, 'PASTELERÍA Y PANADERÍA', 3),
  ('COPAS MARTINI', null, null, 'PASTELERÍA', 13),
  ('COPA MARGARITA', null, null, 'PASTELERÍA', 1),
  ('PALLET DE MADERA', null, null, 'PASTELERÍA Y PANADERÍA', 3),
  ('TERMOMETRO DIGITAL', null, 'ELITECH TPM-10F', 'PASTELERÍA Y PANADERÍA', 4),
  ('SIFÓN MULTIFUNCIONAL', '1L', 'ISI', 'PANADERÍA', 1),
  ('COLORÍMETRO PARA CLORO UHR', null, 'HANNA', 'PANADERÍA', 1),
  ('CUCHILLO SUSHI', 'YANAGIBA 13 PULGADAS', 'TRAMONTINA', 'PANADERÍA', 2),
  ('CUCHILLO SUSHI', 'YANAGIBA 9 PULGADAS', 'TRAMONTINA', 'PANADERÍA', 1),
  ('CUCHILLO SUSHI', 'DEBA 8 PULGADAS', 'TRAMONTINA', 'PANADERÍA', 1),
  ('ALCOHOLÍMETRO', null, null, 'PANADERÍA', 1),
  ('AIREADOR PORTÁTIL', null, 'FOAM KIT DELUXE', 'PANADERÍA', 1),
  ('PH TESTER RIO 9895', null, 'HANNA', 'PANADERÍA', 1),
  ('SIFÓN MULTIFUNCIONAL', 'GOURMET WHIP 0.5L', 'ISI', 'PANADERÍA', 2),
  ('PROCESADOR DE VERDURAS', 'MAQUINA', 'DAKOTA', 'PASTELERÍA', 1),
  ('COLADOR', 'PLÁSTICO,12 CM DE DIÁMETRO', null, 'PASTELERÍA', 1),
  ('TACHOS DE BASURA', 'INORGÁNICO, ORGÁNICO, VIDRIOS', null, 'PASTELERÍA Y PANADERÍA', 3),
  ('TABLAS DE PICAR', 'BLANCAS', null, null, 2),
  ('TABLA DE PICAR', 'AMARILLO', null, null, 1),
  ('TAPER CONSERVADOR', '6.1L', 'BASA', 'PASTELERÍA', 4),
  ('TAPER CONSERVADOR', '1L, CON TAPA ROSCA', 'REY', 'PASTELERÍA', 6),
  ('CUCHILLO SERRUCHO', 'ACERO INOX, MANGO NEGRO DE PLÁSTICO', 'FACUSA', 'PASTELERÍA', 2),
  ('ENGRAMPADORA', null, 'ARTESCO', 'PASTELERÍA', 1),
  ('TACHO CONSERVADOR', 'COLORES, 51.7L', 'REY', 'PANADERÍA', 4),
  ('HORNO', 'NEGRO, DOS NIVELES', 'PRISMAFOOD', 'PANADERÍA', 1);

  -- 1) lo que no está en el PDF: de baja
  update utensilio u set activo = false
   where u.area_id = v_area and u.activo
     and not exists (select 1 from pdf p where upper(p.nombre) = upper(u.nombre)
                       and coalesce(upper(p.especificacion), '') = coalesce(upper(u.especificacion), '')
                       and coalesce(upper(p.marca), '') = coalesce(upper(u.marca), ''));

  -- 2) lo del PDF que falte: se reactiva o se agrega; ubicación como en el PDF
  for r in select * from pdf loop
    select id into v_id from utensilio u where u.area_id = v_area and upper(u.nombre) = upper(r.nombre)
       and coalesce(upper(u.especificacion), '') = coalesce(upper(r.especificacion), '')
       and coalesce(upper(u.marca), '') = coalesce(upper(r.marca), '');
    if v_id is null then
      insert into utensilio (area_id, nombre, especificacion, marca, ubicacion) values (v_area, r.nombre, r.especificacion, r.marca, r.ubicacion);
    else
      update utensilio set activo = true, ubicacion = coalesce(r.ubicacion, ubicacion) where id = v_id;
    end if;
  end loop;

  -- 3) stock del PDF (ajuste con lo que había antes)
  insert into utensilio_conteo (area_id, observacion, tipo, terminado_at)
  values (v_area, 'Inventario del PDF (21/12/2026)', 'ajuste', now()) returning id into v_aj;
  insert into utensilio_conteo_detalle (conteo_id, utensilio_id, anterior, contado)
  select v_aj, u.id, u.stock, p.stock
    from utensilio u join pdf p on upper(p.nombre) = upper(u.nombre)
     and coalesce(upper(p.especificacion), '') = coalesce(upper(u.especificacion), '')
     and coalesce(upper(p.marca), '') = coalesce(upper(u.marca), '')
   where u.area_id = v_area and u.activo and p.stock is not null
     and (u.contado_at is null or u.stock <> p.stock);
  update utensilio u set stock = d.contado, contado_at = now()
    from utensilio_conteo_detalle d where d.conteo_id = v_aj and d.utensilio_id = u.id;
  if not exists (select 1 from utensilio_conteo_detalle where conteo_id = v_aj) then delete from utensilio_conteo where id = v_aj; end if;
end $$;

-- Resultado: cuántos activos, con cantidad, sin cantidad, y los dados de baja hoy
select count(*) filter (where activo) as activos,
       count(*) filter (where activo and contado_at is not null) as con_cantidad,
       count(*) filter (where activo and contado_at is null) as sin_cantidad,
       sum(stock) filter (where activo) as unidades
  from utensilio where area_id = (select id from utensilio_area where nombre = 'Repostería');
