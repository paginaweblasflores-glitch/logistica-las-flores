import 'server-only'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { fmtDate } from '@/lib/format'
import type { DatosPedido } from '@/lib/pedidos'
import { Badge } from '@/components/ui'

const UUID = /^[0-9a-f-]{36}$/i

/** Un pedido por su id (sin id: el abierto). null si no existe o este panel no puede verlo. */
export async function leerPedido(id?: string) {
  if (id && !UUID.test(id)) return null
  const { data, error } = await (await createClient()).rpc('fn_pd_pedido', { p_id: id ?? null })
  if (error) throw error
  return data as DatosPedido | null
}

/** El detalle de una compra ya cerrada. */
export async function compraCerrada(id: string) {
  const datos = await leerPedido(id)
  if (!datos || datos.pedido.estado === 'abierto') notFound()
  return datos
}

export function EstadoPedidoBadge({ pedido }: { pedido: DatosPedido['pedido'] }) {
  if (pedido.estado === 'abierto') return <Badge tone="amber">Las áreas siguen pidiendo</Badge>
  if (pedido.estado === 'cerrado') return <Badge tone="blue">Falta la conformidad de Producción</Badge>
  return <Badge tone="green">Conforme de Producción · {fmtDate(pedido.conforme_at, true)}</Badge>
}
