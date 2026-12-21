'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { run, afecto, check, enUnaOperacion, type ActionResult } from '@/lib/actions'
import { parseLines, num } from '@/lib/lines'
import { agruparLineas } from '@/lib/juntado'

export async function crearRequerimiento(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const lineas = parseLines(fd.get('lineas')).filter((l) => Number(l.cantidad) > 0)
    const localId = String(fd.get('local') ?? '')
    if (!localId) return { error: 'Seleccione el negocio.' }
    if (!fd.get('area')) return { error: 'Seleccione el área que solicita.' }
    if (!String(fd.get('solicitante') ?? '').trim()) return { error: 'Indique quién solicita.' }
    if (!lineas.length) return { error: 'Agregue al menos un bien con cantidad.' }
    const fotoValida = (v: unknown) => typeof v === 'string' && v.startsWith('data:image/') && v.length <= 1_400_000
    if (lineas.some((l) => l.imagen && !fotoValida(l.imagen))) return { error: 'Alguna foto referencial no es válida o pesa más de 1 MB.' }
    // «Firmar»: vale solo si es el mismo nombre de quien solicita; la hora es la del envío
    const solicitante = String(fd.get('solicitante')).trim().toUpperCase()
    const firmado = String(fd.get('firmado') ?? '')
    if (firmado && firmado !== solicitante) return { error: 'La firma no coincide con el nombre de quien solicita: firme de nuevo.' }
    // «Subir firma»: la foto de su firma (ya reducida en el navegador)
    const firmaImagen = fd.get('firma_imagen')
    if (firmaImagen && !fotoValida(firmaImagen)) return { error: 'La imagen de la firma no es válida o pesa más de 1 MB.' }
    const supabase = await createClient()

    // Stock actual en el almacén principal del negocio (se guarda como referencia)
    // (las áreas escriben sus bienes: sin productos del catálogo no hay stock que consultar)
    const ids = lineas.map((l) => l.producto_id).filter(Boolean) as string[]
    const { data: alm } = ids.length ? await supabase.from('almacen').select('id').eq('local_id', localId).eq('es_principal', true).maybeSingle() : { data: null }
    const stock = new Map<string, number>()
    if (ids.length && alm) {
      const { data } = await supabase.from('stock').select('producto_id, cantidad').eq('almacen_id', alm.id).in('producto_id', ids)
      for (const s of data ?? []) stock.set(s.producto_id, Number(s.cantidad))
    }

    // requerimiento y sus bienes juntos (sin requerimientos vacíos si falla un bien)
    const hecho = await enUnaOperacion(supabase, [{ insertar: 'requerimiento', como: 'req', valores: {
      local_id: localId, area_id: fd.get('area') || null, solicitante,
      cargo_solicitante: String(fd.get('cargo') ?? '').trim() || null, firmado_at: firmado ? new Date().toISOString() : null,
      firma_solicitante: firmado ? null : (firmaImagen as string) || null,
      prioridad: String(fd.get('prioridad') ?? 'normal'), fecha_requerida: fd.get('fecha_requerida') || null,
      observacion: fd.get('observacion') || null,
    } }, { insertar: 'requerimiento_detalle', valores: lineas.map((l) => ({
      requerimiento_id: '@id:req', producto_id: l.producto_id || null, descripcion: l.descripcion,
      stock_actual: l.producto_id ? stock.get(l.producto_id) ?? 0 : null, cantidad_solicitada: num(l.cantidad),
      precio_estimado: num(l.precio_estimado), motivo: l.motivo || null,
      marca: l.marca || null, area_destino: l.area_destino ? String(l.area_destino).toUpperCase() : null,
      imagen: fotoValida(l.imagen) ? l.imagen : null,
      // la unidad en que lo pide el área (Unidad, Caja, Kilo…)
      unidad_pedido_id: l.unidad_id || null, cantidad_pedida: l.unidad_id ? num(l.cantidad) : null,
    })) }])
    revalidatePath('/requerimientos')
    redirect(`/requerimientos/${hecho.req}`)
  })
}

/** Requerimiento del ALMACÉN: su lista de productos (de su almacén) para reponer stock. Sin área, firma ni precio. */
export async function crearRequerimientoAlmacen(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    // con «Todos» arriba: productos de varios almacenes (cada línea con el suyo) → un requerimiento por almacén
    const varios = fd.get('varios') === '1'
    const lineas = parseLines(fd.get('lineas'))
      .filter((l) => l.producto_id && Number(l.cantidad) > 0 && (!varios || l.almacen_id))
      .map((l) => ({ ...(varios ? { almacen_id: l.almacen_id } : {}), producto_id: l.producto_id, cantidad: num(l.cantidad),
        unidad_id: l.unidad_elegida || l.unidad_id || null, equivale: l.equivale ? num(l.equivale) : null, observacion: l.observacion || null }))
    if (!varios && !fd.get('almacen')) return { error: 'Elija arriba el almacén.' }
    if (!lineas.length) return { error: 'Agregue al menos un producto con cantidad.' }
    const supabase = await createClient()
    if (varios) {
      check(await supabase.rpc('fn_crear_requerimientos_almacenes', {
        p_lineas: lineas, p_fecha_requerida: fd.get('fecha_requerida') || null, p_observacion: String(fd.get('observacion') ?? ''),
      }))
      revalidatePath('/requerimientos')
      redirect('/requerimientos')
    }
    const { data, error } = await supabase.rpc('fn_crear_requerimiento_almacen', {
      p_almacen: String(fd.get('almacen')), p_lineas: lineas,
      p_fecha_requerida: fd.get('fecha_requerida') || null, p_observacion: String(fd.get('observacion') ?? ''),
    })
    if (error) throw error
    revalidatePath('/requerimientos')
    redirect(`/requerimientos/${data}`)
  })
}

export async function aprobarRequerimiento(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    const id = String(fd.get('id'))
    const { data: actual } = await supabase.from('requerimiento').select('estado, origen').eq('id', id).single()
    if (actual?.estado !== 'solicitado') return { error: 'Este requerimiento ya fue revisado: solo puede consultarse.' }
    // { detalle_id: cantidad aprobada } — los productos no marcados llegan con 0 (no aprobados)
    const aprobadas = JSON.parse(String(fd.get('aprobadas') ?? '{}')) as Record<string, number>
    // 1) validar TODO antes de escribir
    const { data: sol } = await supabase.from('requerimiento_detalle').select('id, cantidad_solicitada').eq('requerimiento_id', id)
    const tope = Object.fromEntries((sol ?? []).map((d) => [d.id, Number(d.cantidad_solicitada)]))
    if (Object.keys(aprobadas).some((det) => !(det in tope))) return { error: 'Uno de los productos no pertenece a este requerimiento. Recargue la página.' }
    if (Object.values(aprobadas).some((c) => !Number.isFinite(Number(c)) || Number(c) < 0)) return { error: 'Las cantidades aprobadas no pueden ser negativas.' }
    // no se aprueba más de lo pedido
    if (Object.entries(aprobadas).some(([det, cant]) => Number(cant) > tope[det] + 0.0001)) return { error: 'No se puede aprobar más de lo que se pidió.' }
    const alguno = Object.values(aprobadas).some((c) => Number(c) > 0)
    const aprobador = String(fd.get('aprobador') ?? '')
    // quién lo aprobó: el que firmó la hoja impresa (Fernanda, Betsy o Mijaíl)
    // el de las áreas lleva quién lo aprobó (firmó la hoja); el del almacén solo se aprueba
    if (alguno && !aprobador && actual?.origen !== 'almacen') return { error: 'Elija quién aprobó el requerimiento (quien firmó la hoja).' }
    const { data: ap } = aprobador ? await supabase.from('requerimiento_aprobador').select('nombre').eq('id', aprobador).maybeSingle() : { data: null }
    // 2) tomar el requerimiento solo si sigue «solicitado» (si otra pestaña ya lo revisó, no se pisa)
    afecto(await supabase.from('requerimiento').update({
      estado: alguno ? 'aprobado' : 'rechazado', aprobador_id: aprobador || null,
      aprobado_por: ap?.nombre ?? 'Logística', aprobado_at: new Date().toISOString(),
    }).eq('id', id).eq('estado', 'solicitado').select('id'), 'Este requerimiento ya fue revisado: recargue la página.')
    // 3) cantidades aprobadas, cada una acotada a ESTE requerimiento
    for (const [det, cant] of Object.entries(aprobadas)) {
      check(await supabase.from('requerimiento_detalle').update({ cantidad_aprobada: Number(cant) }).eq('id', det).eq('requerimiento_id', id))
    }
    revalidatePath('/requerimientos', 'layout')
    return { message: alguno ? 'Requerimiento aprobado: ya puede pasar a cotización o compra.' : 'No se aprobó ningún producto: el requerimiento quedó rechazado.' }
  })
}

export async function cambiarEstadoRequerimiento(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    const id = String(fd.get('id'))
    const estado = String(fd.get('estado'))
    const { data: actual } = await supabase.from('requerimiento').select('estado').eq('id', id).single()
    if (estado === 'atendido' && actual?.estado !== 'aprobado') return { error: 'Solo un requerimiento aprobado puede marcarse como atendido sin compra.' }
    const extra: Record<string, unknown> = { estado }
    if (estado === 'atendido') extra.atendido_at = new Date().toISOString()
    check(await supabase.from('requerimiento').update(extra).eq('id', id))
    revalidatePath('/requerimientos', 'layout')
    return { message: 'Estado actualizado.' }
  })
}

export async function cotizarRequerimiento(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    const id = String(fd.get('id'))
    const { data: est } = await supabase.from('requerimiento').select('estado').eq('id', id).single()
    if (est?.estado !== 'aprobado') return { error: 'Solo se cotiza un requerimiento aprobado que aún no pasó a cotización ni compra.' }
    const { data: r } = await supabase.from('requerimiento')
      .select('local_id, numero, requerimiento_detalle(id, producto_id, descripcion, cantidad_solicitada, cantidad_aprobada, cantidad_pedida, pedida:unidad_pedido_id(nombre), producto:producto_id(unidad:unidad_id(codigo)))')
      .eq('id', id).single()
    type D = { id: string; producto_id: string | null; descripcion: string; cantidad_solicitada: number; cantidad_aprobada: number | null
      cantidad_pedida: number | null; pedida: { nombre: string } | null; producto: { unidad: { codigo: string } } | null }
    // se cotiza en la unidad en que se pidió (3 Saco): factor = unidades del producto por cada una
    const factor = (d: D) => (Number(d.cantidad_pedida) > 0 && d.pedida && Number(d.cantidad_pedida) !== Number(d.cantidad_solicitada) ? Number(d.cantidad_solicitada) / Number(d.cantidad_pedida) : 1)
    // Solo lo aprobado pasa a cotización (si aún no se aprobó, se cotiza lo solicitado)
    const ids = await enUnaOperacion(supabase, [
      { actualizar: 'requerimiento', valores: { estado: 'en_cotizacion' }, donde: { id, estado: ['aprobado'] },
        exigir: 'Este requerimiento ya pasó a cotización o compra: recargue la página.' },
      { insertar: 'cotizacion', como: 'cot', valores: { requerimiento_id: id, local_id: r!.local_id, titulo: `Requerimiento ${r!.numero}` } },
      { insertar: 'cotizacion_item', valores: ((r!.requerimiento_detalle ?? []) as unknown as D[]).filter((d) => d.cantidad_aprobada === null || Number(d.cantidad_aprobada) > 0).map((d) => ({
      cotizacion_id: '@id:cot', requerimiento_detalle_id: d.id, producto_id: d.producto_id, descripcion: d.descripcion,
      cantidad: d.cantidad_aprobada ?? d.cantidad_solicitada, unidad: d.producto?.unidad.codigo ?? d.pedida?.nombre ?? 'UND',
      ...(factor(d) !== 1 ? { factor: factor(d), unidad_pedido: d.pedida!.nombre, cantidad_pedida: Math.round(Number(d.cantidad_aprobada ?? d.cantidad_solicitada) / factor(d) * 10000) / 10000 } : {}),
    })) },
    ])
    revalidatePath('/requerimientos', 'layout')
    redirect(`/cotizaciones/${ids.cot}`)
  })
}

/** RL: la imagen del pedido lleva un número correlativo (PED-LF-2026-0001); los productos quedan enviados con él */
export async function crearPedido(lineas: string[]): Promise<{ numero?: string; error?: string }> {
  if (!lineas.length) return { error: 'No hay productos marcados.' }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('fn_pedido_crear', { p_detalles: lineas })
  if (error) return { error: error.message }
  revalidatePath('/requerimientos', 'layout')
  return { numero: data as string }
}

/** No se llegó a enviar (se cerró el menú de compartir): se quita la marca y el número vuelve si era el último */
export async function descartarPedido(numero: string): Promise<void> {
  const supabase = await createClient()
  await supabase.rpc('fn_pedido_descartar', { p_numero: numero })
  revalidatePath('/requerimientos', 'layout')
}

/** RL: Logística marca (o desmarca) como enviados al proveedor los productos de la imagen / PDF que descargó */
export async function marcarEnviados(lineas: string[], enviado = true): Promise<ActionResult> {
  return run(async () => {
    if (!lineas.length) return { error: 'No hay productos marcados.' }
    const supabase = await createClient()
    check(await supabase.rpc('fn_marcar_enviados', { p_detalles: lineas, p_enviado: enviado }))
    revalidatePath('/requerimientos', 'layout')
    return { message: enviado ? 'Marcados como enviados.' : 'Se quitó la marca de enviado.' }
  })
}

/**
 * RL: «Solicitar cotización» con los productos que marcó Fernanda. Un producto pedido en varios requerimientos
 * del día va en UNA línea con la cantidad sumada (en la unidad en que se pidió si todos la pidieron igual).
 */
export async function cotizarJuntado(consolidadoId: string, lineas: string[]): Promise<ActionResult> {
  return run(async () => {
    if (!lineas.length) return { error: 'Marque los productos que va a cotizar.' }
    const supabase = await createClient()
    const [{ data: rl }, { data: det }] = await Promise.all([
      supabase.from('requerimiento_consolidado').select('numero, local_id').eq('id', consolidadoId).single(),
      supabase.from('requerimiento_detalle')
        .select('id, producto_id, descripcion, cantidad_solicitada, cantidad_aprobada, cantidad_pedida, unidad_pedido_id, pedida:unidad_pedido_id(nombre), producto:producto_id(unidad:unidad_id(codigo)), requerimiento:requerimiento_id(consolidado_id)')
        .in('id', lineas),
    ])
    type D = { id: string; producto_id: string | null; descripcion: string; cantidad_solicitada: number; cantidad_aprobada: number | null
      cantidad_pedida: number | null; unidad_pedido_id: string | null; pedida: { nombre: string } | null
      producto: { unidad: { codigo: string } } | null; requerimiento: { consolidado_id: string | null } | null }
    const ds = ((det ?? []) as unknown as D[]).filter((d) => d.requerimiento?.consolidado_id === consolidadoId)
    if (!rl || !ds.length) return { error: 'Esos productos no son de este requerimiento. Recargue la página.' }
    const grupos = agruparLineas(ds)
    const ids = await enUnaOperacion(supabase, [
      { insertar: 'cotizacion', como: 'cot', valores: { consolidado_id: consolidadoId, local_id: rl.local_id, titulo: `Requerimiento ${rl.numero}` } },
      { insertar: 'cotizacion_item', valores: grupos.map((g) => ({
        cotizacion_id: '@id:cot', requerimiento_detalle_id: g.lineas[0].id, producto_id: g.lineas[0].producto_id, descripcion: g.lineas[0].descripcion,
        cantidad: g.base, unidad: g.lineas[0].producto?.unidad.codigo ?? 'UND',
        ...(g.pedida && g.pedida.factor !== 1 ? { factor: g.pedida.factor, unidad_pedido: g.pedida.nombre, cantidad_pedida: g.pedida.cantidad } : {}),
      })) },
    ])
    revalidatePath('/requerimientos', 'layout')
    redirect(`/cotizaciones/${ids.cot}`)
  })
}
