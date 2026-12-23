-- 150 · Borra los pedidos de verduras y frutas de PRUEBA y deja la numeración lista para empezar en CV-0001.
-- Borra: pedidos, lo que pidió cada área, lo recibido y los precios. NO toca productos, áreas, usuarios ni nada del almacén.
-- No se puede deshacer. Seguro: si ya hay pedidos hechos desde el 23/12/2026, no borra nada y avisa.
do $$
begin
  if exists (select 1 from public.pd_linea  where created_at >= timestamptz '2026-12-23 00:00-05')
  or exists (select 1 from public.pd_pedido where created_at >= timestamptz '2026-12-23 00:00-05') then
    raise exception 'No se borró nada: hay pedidos hechos desde el 23/12/2026 y podrían ser reales.';
  end if;
  truncate public.pd_item, public.pd_linea, public.pd_pedido restart identity;
  insert into public.pd_pedido (estado) values ('abierto');       -- el que reciben las áreas
end $$;

-- Resultado: debe decir CV-0001, abierto, 0, 0 y los productos del catálogo completos
select 'CV-' || lpad(numero::text, 4, '0') as pedido, estado, (select count(*) from public.pd_linea) as lineas,
       (select count(*) from public.pd_item) as compras, (select count(*) from public.pd_producto) as productos_catalogo
  from public.pd_pedido;
