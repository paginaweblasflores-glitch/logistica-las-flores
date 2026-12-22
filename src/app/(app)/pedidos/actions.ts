'use server'

import { revalidatePath } from 'next/cache'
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
type Creado = { id: string; nombre: string; unidad: string; nuevo: boolean }
const crear = async (nombre: string, unidad?: string) =>
  check(await (await createClient()).rpc('fn_pd_producto', { p_nombre: nombre, ...(unidad ? { p_unidad: unidad } : {}) })) as Creado
/** Producto nuevo para todas las áreas, desde el buscador (si ya existía con otro plural o tilde, devuelve ese). */
export async function crearProducto(nombre: string): Promise<Creado | { error: string }> {
  let nuevo: Creado | null = null
  const r = await run(async () => { nuevo = await crear(nombre) })
  return nuevo ?? { error: r?.error ?? 'No se pudo agregar.' }
}
/** Producto nuevo desde el Catálogo. */
export async function agregarProducto(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const p = await crear(txt(fd, 'nombre'), txt(fd, 'unidad'))
    if (!p.nuevo) return { error: `Ya está en el catálogo como «${p.nombre}».` }
    revalidatePath('/pedidos', 'layout')
    return { ok: true, message: `«${p.nombre}» agregado para todas las áreas.` }
  })
}

// ── Compras ──
export async function cerrarPedido(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return llamar('fn_pd_cerrar', { p_pedido: txt(fd, 'pedido'), p_fecha: txt(fd, 'fecha') || null }, 'Pedido cerrado. Lo nuevo pasa al siguiente.', true)
}
type DeItem = { pedido: string; producto: string; unidad: string }
export async function guardarPrecio(i: DeItem, precio: number | null, precioUnidad: string, observacion: string): Promise<ActionResult> {
  return llamar('fn_pd_precio', { p_pedido: i.pedido, p_producto: i.producto, p_unidad: i.unidad, p_precio: precio, p_precio_unidad: precioUnidad, p_observacion: observacion })
}

// ── Producción ──
export async function guardarIngreso(i: DeItem, cantidad: number, unidad: string): Promise<ActionResult> {
  return llamar('fn_pd_ingreso', { p_pedido: i.pedido, p_producto: i.producto, p_unidad: i.unidad, p_ingreso: cantidad, p_ingreso_unidad: unidad })
}
export async function darConformidad(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return llamar('fn_pd_conforme', { p_pedido: txt(fd, 'pedido') }, 'Conformidad registrada.', true)
}
