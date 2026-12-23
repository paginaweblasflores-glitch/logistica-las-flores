/**
 * Pedidos de verduras y frutas (migración 140): las áreas piden, Compras ve la lista sumada y pone precios, Producción
 * pesa el total que llegó, lo reparte y da su conformidad. Mundo aparte del almacén: tablas pd_*, solo por funciones fn_pd_*.
 */
import { fmtQty } from '@/lib/format'

/** Unidades en que se pide (los gramos se guardan en kilos para poder sumarse) */
const NOMBRES: Record<string, [singular: string, plural: string]> = {
  KG: ['KG', 'KG'], G: ['GRAMOS', 'GRAMOS'], Unidad: ['UNIDAD', 'UNIDADES'], Atado: ['ATADO', 'ATADOS'], Pack: ['PACK', 'PACKS'], Saco: ['SACO', 'SACOS'],
  Caja: ['CAJA', 'CAJAS'], Pote: ['POTE', 'POTES'], Bolsa: ['BOLSA', 'BOLSAS'], Soles: ['SOLES', 'SOLES'],
}
export const UNIDADES = Object.entries(NOMBRES).map(([id, [nombre]]) => ({ id, nombre }))
/** Las que puede tener un producto del catálogo */
export const UNIDADES_PRODUCTO = UNIDADES.filter((u) => u.id !== 'G' && u.id !== 'Soles')
export const nombreUnidad = (u: string) => NOMBRES[u]?.[0] ?? u

/** Cómo se escribe una cantidad guardada: 0.5 KG → 500 en gramos */
export const comoSeEscribe = (cantidad: number, unidad: string) =>
  unidad === 'KG' && cantidad > 0 && cantidad < 1 ? { valor: Math.round(cantidad * 1000), unidad: 'G' } : { valor: cantidad, unidad }

/** «4.5 KG», «500 GRAMOS», «2 ATADOS», «S/ 2» */
export function cantidadDe(cantidad: number, unidad: string) {
  if (unidad === 'Soles') return `S/ ${fmtQty(cantidad)}`
  const e = comoSeEscribe(cantidad, unidad)
  if (e.unidad === 'G') return `${fmtQty(e.valor)} ${NOMBRES.G[1]}`
  return `${fmtQty(cantidad)} ${cantidad === 1 ? nombreUnidad(unidad) : NOMBRES[unidad]?.[1] ?? unidad}`
}

export type LineaArea = { id: string; producto_id: string; nombre: string; cantidad: number; unidad: string }
export type ProductoArea = { id: string; nombre: string; unidad: string }
export type DatosArea = { area: string; productos: ProductoArea[]; lineas: LineaArea[] }

export type EstadoPedido = 'abierto' | 'cerrado' | 'conforme'
export type PedidoResumen = { id: string; numero: number; estado: EstadoPedido; fecha: string | null }
export type ItemPedido = {
  producto_id: string; nombre: string; unidad: string; pedido: number
  ingreso: number | null; ingreso_unidad: string | null; precio: number | null; observacion: string | null; total: number | null
  areas: { area: string; cantidad: number }[]
}
export type DatosPedido = { pedido: PedidoResumen & { conforme_at: string | null }; items: ItemPedido[] }

export const claveItem = (i: ItemPedido) => `${i.producto_id}|${i.unidad}`
/** Compra de verduras: «CV-0001» */
export const codigoCompra = (numero: number) => `CV-${String(numero).padStart(4, '0')}`

/** Lo pagado por el producto, igual que pd_item.total en la base (si no llegó, no lleva precio) */
export const totalDe = (i: Pick<ItemPedido, 'ingreso' | 'precio'>) => i.precio ?? (i.ingreso === 0 ? 0 : null)
/** El «precio» del cuaderno: lo pagado entre lo que llegó (o lo pedido, si aún no se verifica) */
export function precioUnitario(i: ItemPedido) {
  const cantidad = i.ingreso ?? i.pedido
  return i.total === null || !cantidad ? null : i.total / cantidad
}
export const sumaTotal = (items: ItemPedido[]) => items.reduce((s, i) => s + (i.total ?? 0), 0)
export const sinPrecio = (items: ItemPedido[]) => items.filter((i) => i.total === null).length

/** Una compra en la tabla de Contabilidad y Logística (fn_pd_libro) */
export type CompraLibro = { id: string; numero: number; fecha: string | null; estado: EstadoPedido; productos: number; sin_precio: number; total: number | null }
export const estadoLibro = (c: Pick<CompraLibro, 'estado' | 'sin_precio'>): { nombre: string; tono: 'amber' | 'blue' | 'green' } =>
  c.estado === 'abierto' ? { nombre: 'Pedido abierto', tono: 'amber' } : c.sin_precio ? { nombre: 'Falta precio', tono: 'amber' }
    : c.estado === 'cerrado' ? { nombre: 'Falta conformidad', tono: 'blue' } : { nombre: 'Conforme', tono: 'green' }
