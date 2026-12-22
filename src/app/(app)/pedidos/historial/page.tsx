import { History } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { paginar } from '@/lib/paginacion'
import { EmptyState, PageHeader, Pagination, Section } from '@/components/ui'
import { TablaHistorial, type PedidoHistorial } from './tabla'

export const metadata = { title: 'Historial de pedidos' }

/** Todos los pedidos del área; la fila lleva a su detalle. Solo se ven. */
export default async function HistorialVerdurasPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()])
  const { from, size } = paginar(params)
  const { data, error } = await supabase.rpc('fn_pd_historial', { p_desde: from, p_limite: size })
  if (error) throw error
  const { area, total, pedidos } = data as { area: string; total: number; pedidos: PedidoHistorial[] }
  return (
    <>
      <PageHeader title={`Historial de pedidos · ${area}`} />
      <Section icon={History} title="Pedidos" bodyClassName="p-0">
        {pedidos.length ? <><TablaHistorial pedidos={pedidos} /><Pagination total={total} /></> : <EmptyState title="Todavía no ha pedido nada" />}
      </Section>
    </>
  )
}
