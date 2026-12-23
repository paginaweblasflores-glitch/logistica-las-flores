import type { LucideIcon } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { paginar } from '@/lib/paginacion'
import { ActualizarAlVolver } from '@/components/actualizar-al-volver'
import { EmptyState, PageHeader, Pagination, Section } from '@/components/ui'
import { TablaCompras, type CompraCerrada } from './compras/tabla'

/** Pantalla con la tabla de compras cerradas: «Registrar precios» (Compras) y «Verificar peso» (Producción). */
export async function PantallaCompras({ titulo, icono, ruta, precios, params }: {
  titulo: string; icono: LucideIcon; ruta: string; precios?: boolean; params: Record<string, string>
}) {
  const { from, size } = paginar(params)
  const { data, error } = await (await createClient()).rpc('fn_pd_compras', { p_desde: from, p_limite: size })
  if (error) throw error
  const { total, compras } = data as { total: number; compras: CompraCerrada[] }
  return (
    <>
      <ActualizarAlVolver />
      <PageHeader title={titulo} />
      <Section icon={icono} title="Compras" bodyClassName="p-0">
        {compras.length ? <><TablaCompras compras={compras} ruta={ruta} precios={precios} /><Pagination total={total} /></> : <EmptyState title="Todavía no hay compras cerradas" />}
      </Section>
    </>
  )
}
