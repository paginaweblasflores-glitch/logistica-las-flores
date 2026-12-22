/**
 * Pedidos de verduras y frutas (migración 140): las áreas piden, Compras ve la lista sumada y pone precios, Producción
 * pesa el total que llegó, lo reparte y da su conformidad. Mundo aparte del almacén: tablas pd_*, solo por funciones fn_pd_*.
 */
import { fmtDate, fmtQty } from '@/lib/format'

/** Unidades en que se pide (los gramos se guardan en kilos para poder sumarse) */
const NOMBRES: Record<string, [singular: string, plural: string]> = {
  KG: ['KG', 'KG'], G: ['Gramos', 'gramos'], Unidad: ['Unidad', 'unidades'], Atado: ['Atado', 'atados'], Pack: ['Pack', 'packs'], Saco: ['Saco', 'sacos'],
  Caja: ['Caja', 'cajas'], Pote: ['Pote', 'potes'], Bolsa: ['Bolsa', 'bolsas'], Soles: ['Soles', 'soles'],
}
export const UNIDADES = Object.entries(NOMBRES).map(([id, [nombre]]) => ({ id, nombre }))
/** El precio nunca es «por gramo» ni «por sol» */
export const UNIDADES_PRECIO = UNIDADES.filter((u) => u.id !== 'G' && u.id !== 'Soles')
export const nombreUnidad = (u: string) => NOMBRES[u]?.[0].toLowerCase().replace('kg', 'KG') ?? u

/** Cómo se escribe una cantidad guardada: 0.5 KG → 500 en gramos */
export const comoSeEscribe = (cantidad: number, unidad: string) =>
  unidad === 'KG' && cantidad > 0 && cantidad < 1 ? { valor: Math.round(cantidad * 1000), unidad: 'G' } : { valor: cantidad, unidad }

/** «4.5 KG», «500 g», «2 atados», «S/ 2» */
export function cantidadDe(cantidad: number, unidad: string) {
  if (unidad === 'Soles') return `S/ ${fmtQty(cantidad)}`
  const e = comoSeEscribe(cantidad, unidad)
  if (e.unidad === 'G') return `${fmtQty(e.valor)} g`
  return `${fmtQty(cantidad)} ${cantidad === 1 ? nombreUnidad(unidad) : NOMBRES[unidad]?.[1] ?? unidad}`
}

export type LineaArea = { id: string; producto_id: string; nombre: string; cantidad: number; unidad: string }
export type ProductoArea = { id: string; nombre: string; unidad: string; mio: boolean }
export type DatosArea = { area: string; productos: ProductoArea[]; lineas: LineaArea[]; anteriores: { id: string; fecha: string; lineas: Omit<LineaArea, 'id' | 'producto_id'>[] }[] }

export type EstadoPedido = 'abierto' | 'cerrado' | 'conforme'
export type PedidoResumen = { id: string; numero: number; estado: EstadoPedido; fecha: string | null }
export type ItemPedido = {
  producto_id: string; nombre: string; unidad: string; pedido: number
  ingreso: number | null; ingreso_unidad: string | null; precio: number | null; precio_unidad: string | null; observacion: string | null; total: number | null
  areas: { area: string; cantidad: number }[]
}
export type DatosPedido = { pedido: PedidoResumen & { conforme_at: string | null }; pedidos: PedidoResumen[]; items: ItemPedido[] }

export const claveItem = (i: ItemPedido) => `${i.producto_id}|${i.unidad}`
export const nombrePedido = (p: PedidoResumen) => (p.estado === 'abierto' ? 'Pedido abierto' : `Compra del ${fmtDate(p.fecha)}`)

/** Lo que llegó × precio, igual que pd_item.total en la base (solo si están en la misma unidad) */
export function totalDe(i: Pick<ItemPedido, 'ingreso' | 'ingreso_unidad' | 'precio' | 'precio_unidad'>) {
  if (i.ingreso === null) return null
  if (i.ingreso === 0) return 0
  if (i.ingreso_unidad === 'Soles') return i.ingreso
  return i.precio !== null && i.precio_unidad === i.ingreso_unidad ? Math.round(i.ingreso * i.precio * 100 + 1e-6) / 100 : null
}
export const sumaTotal = (items: ItemPedido[]) => items.reduce((s, i) => s + (i.total ?? 0), 0)
/** Llegó pero todavía no tiene total: falta el precio o está en otra unidad */
export const sinPrecio = (items: ItemPedido[]) => items.filter((i) => i.ingreso !== null && i.total === null).length
/** El precio se puso en una unidad y llegó en otra (1 saco → 74 KG) */
export const otraUnidad = (i: ItemPedido) => !!i.ingreso && i.precio !== null && i.ingreso_unidad !== 'Soles' && i.precio_unidad !== i.ingreso_unidad
