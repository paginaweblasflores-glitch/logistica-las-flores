import { History } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { paginar } from '@/lib/paginacion'
import { ActualizarAlVolver } from '@/components/actualizar-al-volver'
import { EmptyState, PageHeader, Pagination, Section } from '@/components/ui'
import { TablaCompras, type CompraHistorial } from './tabla'

export const metadata = { title: 'Historial de compras' }

/** Las compras cerradas; la fila lleva a poner sus precios o a volver a imprimirla. */
export default async function HistorialComprasPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()])
  const { from, size } = paginar(params)
  const { data, error } = await supabase.rpc('fn_pd_compras', { p_desde: from, p_limite: size })
  if (error) throw error
  const { total, compras } = data as { total: number; compras: CompraHistorial[] }
  return (
    <>
      <ActualizarAlVolver />
      <PageHeader title="Historial de compras" />
      <Section icon={History} title="Compras" bodyClassName="p-0">
        {compras.length ? <><TablaCompras compras={compras} /><Pagination total={total} /></> : <EmptyState title="Todavía no hay compras cerradas" />}
      </Section>
    </>
  )
}
