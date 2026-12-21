import Link from 'next/link'
import { History } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { fmtDate, fmtInt, fmtSoles } from '@/lib/format'
import { PageHeader, Section, Table, Th, Td, Badge, EmptyState } from '@/components/ui'
import { areaElegida, ChipsArea } from '../datos'

export const metadata = { title: 'Historial de conteos' }

type C = { id: string; numero: number; fecha: string; terminado_at: string | null; estado: string; observacion: string | null
  detalle: { anterior: number; contado: number }[]; roturas: { total: number; anulada: boolean }[] }

/** Todos los conteos del área, del más reciente al más antiguo. Clic en uno para ver su detalle. */
export default async function HistorialConteosPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams
  const { jefe, areas, area } = await areaElegida(params.area)
  if (!area) return <EmptyState title="Sin área asignada" />
  const supabase = await createClient()
  const { data, error } = await supabase.from('utensilio_conteo')
    .select('id, numero, fecha, terminado_at, estado, observacion, detalle:utensilio_conteo_detalle(anterior, contado), roturas:utensilio_rotura(total, anulada)')
    .eq('area_id', area.id).eq('tipo', 'conteo').order('numero', { ascending: false }).limit(200)
  if (error) throw error
  const conteos = (data ?? []) as unknown as C[]

  return (
    <>
      <PageHeader title={`Historial de conteos · ${area.nombre}`} />
      {!jefe && <ChipsArea areas={areas} actual={area.id} ruta="/utensilios/historial" />}
      <Section icon={History} title="Conteos" bodyClassName="p-0" stats={[{ label: 'Conteos', value: fmtInt(conteos.length) }]}>
        {conteos.length ? (
          <Table>
            <thead><tr><Th>N°</Th><Th>Inicio</Th><Th>Terminado</Th><Th right>Contados</Th><Th right>Faltantes</Th><Th right>Descuento</Th><Th /></tr></thead>
            <tbody>
              {conteos.map((c) => {
                const faltan = c.detalle.reduce((s, d) => s + Math.max(d.anterior - d.contado, 0), 0)
                const descuento = c.roturas.filter((r) => !r.anulada).reduce((s, r) => s + Number(r.total), 0)
                const href = `/utensilios/historial/${c.id}`
                return (
                  <tr key={c.id}>
                    <Td><Link href={href} className="font-bold text-brand-600">N° {c.numero}</Link></Td>
                    <Td className="tabular">{fmtDate(c.fecha)}</Td>
                    <Td className="tabular">{c.estado === 'abierto' ? <Badge tone="amber">En curso</Badge> : c.terminado_at ? fmtDate(c.terminado_at) : '—'}</Td>
                    <Td right>{fmtInt(c.detalle.length)}</Td>
                    <Td right className={faltan ? 'font-semibold text-brand-700' : ''}>{c.estado === 'abierto' ? '—' : fmtInt(faltan)}</Td>
                    <Td right className="font-semibold">{c.estado === 'abierto' ? '—' : fmtSoles(descuento)}</Td>
                    <Td right><Link href={href} className="text-xs font-semibold text-brand-600">Ver detalle</Link></Td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        ) : <EmptyState title="Aún no hay conteos" />}
      </Section>
    </>
  )
}
