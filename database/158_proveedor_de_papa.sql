-- 158 · Compras de papa: a quién se le compró. Lo ya registrado queda igual, sin proveedor.
create or replace function public.fn_prod_cuaderno(p_mes date) returns jsonb language sql stable security invoker set search_path = public as $$
with r as (select date_trunc('month', p_mes)::date d, (date_trunc('month', p_mes) + interval '1 month')::date h)
select jsonb_build_object(
  'productos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'unidad', unidad, 'cuaderno', cuaderno, 'kardex', tipo = 'kardex', 'precio', fn_prod_ultimo_precio(id, p_mes)) order by orden, nombre), '[]')
      from prod_producto where activo and cuaderno is not null),
  'filas', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'dia', v.dia, 'cuaderno', v.cuaderno, 'producto_id', v.producto_id, 'producto', v.producto, 'unidad', v.unidad, 'sacos', v.sacos, 'cantidad', v.medida,
      'precio', v.precio, 'total', v.total, 'proveedor', pv.nombre, 'observacion', v.observacion, 'kardex', v.producto_tipo = 'kardex') order by v.dia, v.created_at, v.id), '[]')
      from r, v_prod_mov v left join prod_proveedor pv on pv.id = v.proveedor_id where v.tipo = 'ingreso' and v.cuaderno is not null and v.dia >= r.d and v.dia < r.h),
  -- a quienes ya se les compró papa, para elegirlos de la lista
  'proveedores', (select coalesce(jsonb_agg(nombre order by nombre), '[]') from prod_proveedor pv where activo
      and exists (select 1 from prod_movimiento m join prod_producto p on p.id = m.producto_id where m.proveedor_id = pv.id and p.cuaderno = 'papa' and not m.anulado)));
$$;

create or replace function public.fn_prod_guardar_compra(p_id uuid, p jsonb) returns uuid language plpgsql security invoker set search_path = public as $$
declare pr prod_producto; v_dia date; v_cua text := p->>'cuaderno'; v_nom text := nullif(upper(regexp_replace(trim(coalesce(p->>'producto', '')), '\s+', ' ', 'g')), '');
  v_cant numeric := nullif(p->>'cantidad', '')::numeric; v_sacos numeric := nullif(p->>'sacos', '')::numeric; v_precio numeric := nullif(p->>'precio', '')::numeric; v_creado timestamptz := clock_timestamp(); viejo prod_movimiento; v_id uuid;
  v_prov uuid; v_pnom text := nullif(upper(regexp_replace(trim(coalesce(p->>'proveedor', '')), '\s+', ' ', 'g')), '');
begin
  perform fn_prod_exigir();
  if v_cua not in ('carne', 'papa') then raise exception 'Cuaderno no válido.'; end if;
  v_dia := fn_prod_dia(p->>'dia');
  if v_nom is null then raise exception 'Elija el producto.'; end if;
  select * into pr from prod_producto where upper(nombre) = v_nom and local_id = fn_prod_local();
  if not found then
    insert into prod_producto (nombre, tipo, unidad, usa_sacos, cuaderno, orden)
    values (v_nom, 'compra', case when v_cua = 'carne' and upper(p->>'unidad') = 'UND' then 'UND' else 'KG' end, v_cua = 'papa', v_cua, case v_cua when 'papa' then 199 else 299 end) returning * into pr;
  end if;
  if pr.tipo = 'kardex' then raise exception '% se registra en el Kardex de carnes; aquí aparece solo.', pr.nombre; end if;
  if pr.cuaderno is distinct from v_cua then raise exception '% va en el cuaderno de %.', pr.nombre, coalesce(pr.cuaderno, 'otro'); end if;
  if v_cant is null or v_cant <= 0 then raise exception 'Escriba %.', case pr.unidad when 'UND' then 'cuántas unidades llegaron' else 'cuántos kilos llegaron' end; end if;
  if v_sacos < 0 or v_precio < 0 then raise exception 'No puede ser negativo.'; end if;
  if v_cua = 'papa' and coalesce(v_sacos, 0) <= 0 then raise exception 'Escriba cuántos sacos llegaron.'; end if;
  -- carnes: un solo precio por producto en el mes (el de su liquidación); papa: el de cada compra
  if v_cua = 'carne' then v_sacos := null; v_precio := fn_prod_ultimo_precio(pr.id, v_dia); end if;
  if v_pnom is not null then
    insert into prod_proveedor (nombre) values (v_pnom) on conflict (local_id, upper(nombre)) do update set activo = true returning id into v_prov;
  end if;
  if p_id is not null then
    select * into viejo from prod_movimiento where id = p_id for update;
    if not found or viejo.anulado then raise exception 'Esa fila ya fue corregida o anulada. Actualice la página.'; end if;
    v_creado := viejo.created_at;
    update prod_movimiento set anulado = true, observacion = concat_ws(' · ', observacion, 'CORREGIDO') where id = p_id;
  end if;
  insert into prod_movimiento (fecha, tipo, producto_id, sacos, kilos, cantidad, precio, total, proveedor_id, observacion, created_at)
  values ((v_dia + time '12:00') at time zone 'America/Lima', 'ingreso', pr.id, v_sacos, case pr.unidad when 'KG' then v_cant end, case pr.unidad when 'UND' then v_cant end, v_precio, round(v_precio * v_cant, 2), v_prov,
          nullif(upper(trim(coalesce(p->>'observacion', ''))), ''), v_creado) returning id into v_id;
  return v_id;
end $$;

notify pgrst, 'reload schema';
select 'Compras de papa ya guarda el proveedor' as resultado;
