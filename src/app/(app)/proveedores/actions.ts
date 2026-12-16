'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { run, check, must, type ActionResult } from '@/lib/actions'
import { esTipoProveedor, esComprobante } from '@/lib/proveedor-tipo'

/** Solo los datos del Excel: lo demás del proveedor (tipo, ciudad…) no se toca al editar */
function campos(fd: FormData) {
  const s = (k: string) => (String(fd.get(k) ?? '').trim() || null)
  return {
    fecha_registro: s('fecha_registro') ?? undefined, razon_social: String(fd.get('razon_social') ?? '').trim().toUpperCase(),
    subcategoria: s('subcategoria')?.toUpperCase() ?? null, comprobante: esComprobante(fd.get('comprobante')) ? String(fd.get('comprobante')) : null,
    ruc: s('ruc'), emite_guia: fd.get('emite_guia') === 'si', contacto: s('contacto')?.toUpperCase() ?? null, telefono: s('telefono'),
  }
}

export async function guardarProveedor(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const datos = campos(fd)
    if (!datos.razon_social) return { error: 'La razón social es obligatoria.' }
    if (datos.ruc && !/^\d{11}$/.test(datos.ruc)) return { error: 'El RUC debe tener 11 dígitos.' }
    const supabase = await createClient()
    const id = String(fd.get('id') ?? '')
    if (id) {
      check(await supabase.from('proveedor').update(datos).eq('id', id))
      revalidatePath(`/proveedores/${id}`)
      revalidatePath('/proveedores')
      return { message: 'Proveedor actualizado.' }
    }
    const nuevo = must(await supabase.from('proveedor').insert({ ...datos, nombre_comercial: datos.razon_social }).select('id').single())
    revalidatePath('/proveedores')
    redirect(`/proveedores/${nuevo.id}`)
  })
}

/** Eliminar desde la tabla: si nunca se usó se borra; si tiene compras o cotizaciones queda inactivo */
export async function eliminarProveedor(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    const r = check(await supabase.rpc('fn_eliminar_proveedor', { p_id: String(fd.get('id')) })) as string
    revalidatePath('/proveedores')
    if (r === 'eliminado') redirect('/proveedores')
    return { message: 'Tiene compras o cotizaciones: quedó inactivo para no perder su historial.' }
  })
}

export type ProveedorRapido = { id: string; nombre: string; tipo: string }

/**
 * Alta rápida desde la cotización o la compra (sin salir del formulario): tienda en línea,
 * negocio local o proveedor formal. Solo nombre y tipo: el RUC y demás datos se registran en la compra
 * o en la ficha del proveedor si hiciera falta.
 */
export async function crearProveedorRapido(input: { nombre: string; tipo: string }):
  Promise<{ ok: true; proveedor: ProveedorRapido } | { ok: false; error: string }> {
  try {
    const nombre = input.nombre.trim().toUpperCase()
    const tipo = esTipoProveedor(input.tipo) ? input.tipo : 'proveedor'
    if (nombre.length < 2) return { ok: false, error: 'Escriba el nombre del proveedor o tienda.' }
    const supabase = await createClient()
    const { data: existe } = await supabase.from('proveedor').select('id, razon_social, tipo').ilike('razon_social', nombre).maybeSingle()
    if (existe) return { ok: true, proveedor: { id: existe.id, nombre: existe.razon_social, tipo: existe.tipo } }
    let ciudad: string | null = null
    if (tipo === 'tienda_en_linea') {
      const { data: c } = await supabase.from('ciudad').select('id').eq('nombre', 'En línea').maybeSingle()
      ciudad = c?.id ?? null
    }
    const { data, error } = await supabase.from('proveedor').insert({
      razon_social: nombre, nombre_comercial: nombre, tipo, ciudad_id: ciudad,
      forma_pedido: tipo === 'tienda_en_linea' ? 'Compra en línea' : tipo === 'cadena' ? 'En tienda o por internet' : null,
    }).select('id, razon_social, tipo').single()
    if (error) return { ok: false, error: error.message }
    revalidatePath('/proveedores')
    return { ok: true, proveedor: { id: data.id, nombre: data.razon_social, tipo: data.tipo } }
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
}
