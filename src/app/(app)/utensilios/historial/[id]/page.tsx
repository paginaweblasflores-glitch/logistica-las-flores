import { notFound } from 'next/navigation'
import { ClipboardCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getPanel } from '@/lib/session'
import { fmtDate, fmtInt, fmtSoles } from '@/lib/format'
import type { ParteFaltante } from '@/lib/utensilios'
import { PageHeader, Section, Table, Th, Td, Badge, LinkButton, Note } from '@/components/ui'
import { PrintButton } from '@/components/print-button'

export const metadata = { title: 'Conteo de utensilios' }

type D = { utensilio_id: string; anterior: number; contado: number; partes: ParteFaltante[]
  utensilio: { nombre: string; especificacion: string | null } }
type C = { id: string; numero: number; fecha: string; terminado_at: string | null; estado: string; observacion: string | null
  area: { nombre: string }; detalle: D[]; roturas: { utensilio_id: string; total: number; anulada: boolean }[] }

/** Detalle de un conteo: lo que había, lo contado, la diferencia y su motivo (rotura con responsables y descuento, u otro). */
export default async function ConteoDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const [panel, { data, error }] = await Promise.all([
    getPanel(),
    supabase.from('utensilio_conteo')
      .select(`id, numero, fecha, terminado_at, estado, observacion, area:area_id(nombre),
        detalle:utensilio_conteo_detalle(utensilio_id, anterior, contado, partes, utensilio:utensilio_id(nombre, especificacion)),
        roturas:utensilio_rotura(utensilio_id, total, anulada)`)
      .eq('id', id).eq('tipo', 'conteo').maybeSingle(),
  ])
  if (error) throw error
  if (!data) notFound()
  const c = data as unknown as C
  const abierto = c.estado === 'abierto'
  const descuentoDe = new Map<string, number>()
  for (const r of c.roturas) if (!r.anulada) descuentoDe.set(r.utensilio_id, (descuentoDe.get(r.utensilio_id) ?? 0) + Number(r.total))
  const filas = [...c.detalle].sort((a, b) =>
    Math.min(a.contado - a.anterior, 0) - Math.min(b.contado - b.anterior, 0) || a.utensilio.nombre.localeCompare(b.utensilio.nombre))
  const faltan = filas.reduce((s, d) => s + Math.max(d.anterior - d.contado, 0), 0)
  const sobran = filas.reduce((s, d) => s + Math.max(d.contado - d.anterior, 0), 0)
  const descuento = [...descuentoDe.values()].reduce((s, v) => s + v, 0)

  return (
    <>
      <PageHeader title={`Conteo N° ${c.numero} · ${c.area.nombre}`} back={{ href: '/utensilios/historial', label: 'Historial de conteos' }}
        description={abierto ? `En curso desde el ${fmtDate(c.fecha)}` : `Del ${fmtDate(c.fecha)} al ${fmtDate(c.terminado_at ?? c.fecha)}`}
        actions={abierto
          ? (panel === 'utensilios' ? <LinkButton href="/utensilios/conteo"><ClipboardCheck className="size-4" /> Continuar conteo</LinkButton> : undefined)
          : <PrintButton />} />
      {abierto && <div className="mb-4"><Note tone="warn">Conteo en curso: el stock y los descuentos se aplican al terminarlo.</Note></div>}
      {c.observacion && <div className="mb-4"><Note>{c.observacion}</Note></div>}

      <Section icon={ClipboardCheck} title="Detalle" bodyClassName="p-0"
        stats={[{ label: 'Contados', value: fmtInt(filas.length) }, ...(abierto ? [] : [
          { label: 'Faltantes', value: fmtInt(faltan) }, { label: 'Sobrantes', value: fmtInt(sobran) }, { label: 'Descuento', value: fmtSoles(descuento) }])]}>
        <Table>
          <thead><tr><Th>Utensilio</Th><Th right>Antes</Th><Th right>Contado</Th><Th right>Diferencia</Th><Th>Motivo</Th><Th right>Descuento</Th></tr></thead>
          <tbody>
            {filas.map((d) => {
              const dif = d.contado - d.anterior
              const desc = descuentoDe.get(d.utensilio_id)
              return (
                <tr key={d.utensilio_id}>
                  <Td><span className="font-semibold">{d.utensilio.nombre}</span>{d.utensilio.especificacion && <span className="block text-xs text-muted">{d.utensilio.especificacion}</span>}</Td>
                  <Td right>{fmtInt(d.anterior)}</Td>
                  <Td right className="font-bold">{fmtInt(d.contado)}</Td>
                  <Td right className={dif < 0 ? 'font-bold text-brand-700' : dif > 0 ? 'font-bold text-leaf-600' : 'text-muted'}>{dif > 0 ? `+${dif}` : dif || '—'}</Td>
                  <Td className="max-w-80 text-xs">
                    {d.partes.map((p, i) => (
                      <span key={i} className={i ? 'mt-1.5 block' : 'block'}>
                        {d.partes.length > 1 && <b className="mr-1 text-sm tabular">{p.cantidad}</b>}
                        {p.motivo === 'rotura' ? <><Badge tone="amber">Rotura</Badge> {p.responsables.join(', ')}</> : p.motivo === 'otro' ? <><Badge>Otro</Badge> {p.explicacion}</> : null}
                      </span>
                    ))}
                  </Td>
                  <Td right>{desc ? fmtSoles(desc) : ''}</Td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      </Section>
    </>
  )
}
