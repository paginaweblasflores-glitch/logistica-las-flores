'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { run, check, type ActionResult } from '@/lib/actions'
import { toNumber } from '@/lib/utils'

const txt = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()

/** Llama a una función del pedido; la base valida quién puede hacerlo. */
const llamar = (fn: string, args: Record<string, unknown>, message?: string, recargar = false) => run(async () => {
  check(await (await createClient()).rpc(fn, args))
  if (recargar) revalidatePath('/pedidos')
  return { ok: true, message }
})

// ── Áreas ──
/** La lista completa del área: entran todos los productos o ninguno. */
export async function pedirLista(_: ActionResult, fd: FormData): Promise<ActionResult> {
  let lineas: { producto: string; cantidad: string; unidad: string }[] = []
  try { lineas = JSON.parse(txt(fd, 'lineas') || '[]') } catch { /* sin lista válida: la base responde que falta agregar productos */ }
  return llamar('fn_pd_pedir_lista', { p_lineas: lineas.map((l) => ({ producto: l.producto, cantidad: toNumber(l.cantidad), unidad: l.unidad })) }, 'Pedido enviado a Compras.', true)
}
/** Producto nuevo para todas las áreas, con su única unidad. */
export async function agregarProducto(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const p = check(await (await createClient()).rpc('fn_pd_producto', { p_nombre: txt(fd, 'nombre'), p_unidad: txt(fd, 'unidad') })) as { id: string; nombre: string; nuevo: boolean }
    if (!p.nuevo) return { error: `Ya está en el catálogo como «${p.nombre}».` }
    revalidatePath('/pedidos', 'layout')
    return { ok: true, id: p.id, message: `«${p.nombre}» agregado para todas las áreas.` }
  })
}

// ── Logística: catálogo ──
export async function editarProducto(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    check(await (await createClient()).rpc('fn_pd_producto_editar', { p_id: txt(fd, 'id'), p_nombre: txt(fd, 'nombre'), p_unidad: txt(fd, 'unidad') }))
    revalidatePath('/pedidos', 'layout')
    return { ok: true, message: 'Producto actualizado para todas las áreas.' }
  })
}
export async function eliminarProducto(id: string): Promise<ActionResult> {
  return run(async () => {
    check(await (await createClient()).rpc('fn_pd_producto_eliminar', { p_id: id }))
    revalidatePath('/pedidos', 'layout')
    return { ok: true }
  })
}

// ── Compras ──
export async function cerrarPedido(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const pedido = txt(fd, 'pedido')
  return run(async () => {
    check(await (await createClient()).rpc('fn_pd_cerrar', { p_pedido: pedido, p_fecha: txt(fd, 'fecha') || null }))
    revalidatePath('/pedidos', 'layout')
    redirect(`/pedidos/compras/${pedido}`)
  })
}
/** Los precios y observaciones que cambiaron en una compra: se guardan todos o ninguno. */
export async function guardarPrecios(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    check(await (await createClient()).rpc('fn_pd_precios', { p_pedido: txt(fd, 'pedido'), p_items: JSON.parse(txt(fd, 'precios') || '[]') }))
    revalidatePath('/pedidos', 'layout')
    return { ok: true, message: 'Precios guardados.' }
  })
}

// ── Producción ──
type DeItem = { pedido: string; producto: string; unidad: string }
export async function guardarIngreso(i: DeItem, cantidad: number, unidad: string): Promise<ActionResult> {
  return llamar('fn_pd_ingreso', { p_pedido: i.pedido, p_producto: i.producto, p_unidad: i.unidad, p_ingreso: cantidad, p_ingreso_unidad: unidad })
}
export async function darConformidad(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const pedido = txt(fd, 'pedido')
  return run(async () => {
    check(await (await createClient()).rpc('fn_pd_conforme', { p_pedido: pedido }))
    revalidatePath('/pedidos', 'layout')
    redirect(`/pedidos/repartir/${pedido}`)   // lo que sigue: separar para cada área
  })
}
