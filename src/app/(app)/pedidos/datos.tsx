import 'server-only'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { fmtDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { DatosPedido, PedidoResumen } from '@/lib/pedidos'
import { Badge } from '@/components/ui'

const UUID = /^[0-9a-f-]{36}$/i

/** El pedido elegido con `?p=` (sin elegir: el que falta terminar o, si no hay, el abierto) y la lista para cambiar de día. */
export async function pedidoElegido(p: string | undefined) {
  const { data, error } = await (await createClient()).rpc('fn_pd_pedido', { p_id: p && UUID.test(p) ? p : null })
  if (error) throw error
  return data as DatosPedido
}

/** El detalle de una compra ya cerrada. Si no existe, la base entrega otro pedido: se responde «no encontrado». */
export async function compraCerrada(id: string) {
  const datos = await pedidoElegido(id)
  if (datos.pedido.id !== id || datos.pedido.estado === 'abierto') notFound()
  return datos
}

/** Días de compra: se deslizan de costado en el celular. */
export function ChipsPedido({ pedidos, actual, ruta }: { pedidos: PedidoResumen[]; actual: string; ruta: string }) {
  if (pedidos.length < 2) return null
  return (
    <div className="no-print mb-4 flex gap-2 overflow-x-auto pb-1">
      {pedidos.map((p) => (
        <Link key={p.id} href={`${ruta}?p=${p.id}`} aria-current={p.id === actual ? 'page' : undefined}
              className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors',
                p.id === actual ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink-700 hover:border-brand-300')}>
          {p.estado === 'abierto' ? 'Pedido abierto' : fmtDate(p.fecha).slice(0, 5)}
        </Link>
      ))}
    </div>
  )
}

export function EstadoPedidoBadge({ pedido }: { pedido: DatosPedido['pedido'] }) {
  if (pedido.estado === 'abierto') return <Badge tone="amber">Las áreas siguen pidiendo</Badge>
  if (pedido.estado === 'cerrado') return <Badge tone="blue">Falta la conformidad de Producción</Badge>
  return <Badge tone="green">Conforme de Producción · {fmtDate(pedido.conforme_at, true)}</Badge>
}
