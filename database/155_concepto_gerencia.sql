-- 155 · Kardex de carnes: concepto GERENCIA (carne que sale para gerencia). Descuenta del saldo y sale aparte de las ventas.
insert into public.prod_concepto (codigo, nombre, orden) values ('gerencia', 'Gerencia', 11) on conflict (codigo) do nothing;

select codigo, nombre, orden from public.prod_concepto order by orden;
