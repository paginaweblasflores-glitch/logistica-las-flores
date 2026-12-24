import { BadgeMinus, GlassWater, PackageMinus } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { fmtDate, fmtInt, fmtSoles, hoyLima, MESES } from '@/lib/format'
import { mesAbierto, mesSiguiente, nombreMes, type ParteFaltante } from '@/lib/utensilios'
import { sp } from '@/lib/utils'
import { PageHeader, Section, Table, Th, Td, Badge, EmptyState, FilterBar, FilterField, Note } from '@/components/ui'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { PrintButton } from '@/components/print-button'
import { ReportExport } from '@/components/report-export'
import { areaElegida, ChipsArea } from '../datos'
import { anularRotura } from '../actions'

export const metadata = { title: 'Reporte de utensilios' }

type D = { rotura_id: string; area: string; colaborador_id: string; colaborador: string; monto: number; involucrados: number }
type R = { id: string; fecha: string; cantidad: number; costo: number | null; total: number; reconocida: boolean; observacion: string | null
  foto: string | null; area: { nombre: string }; utensilio: { nombre: string } }
type O = { utensilio_id: string; partes: ParteFaltante[]; utensilio: { nombre: string }; conteo: { id: string; terminado_at: string; area: { nombre: string } } }
type S = { id: string; nombre: string; especificacion: string | null; stock: number; contado_at: string | null; costo: number | null; area: { nombre: string; orden: number } }

/**
 * Reporte del mes (lo que antes se enviaba el día 1 en dos Excel): descuentos por colaborador, roturas y stock actualizado.
 * El mes se cierra solo el día 2 del mes siguiente; desde ahí los montos ya no cambian.
 */
export default async function ReporteUtensiliosPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams
  const hoy = hoyLima()
  const mes = /^\d{4}-\d{2}$/.test(sp(params, 'mes')) ? sp(params, 'mes') : hoy.slice(0, 7)
  const { jefe, areas, area } = await areaElegida(params.area, 'todas')
  const ini = `${mes}-01`, fin = `${mesSiguiente(mes)}-01`

  const supabase = await createClient()
  let dq = supabase.from('v_utensilio_descuento').select('rotura_id, area, colaborador_id, colaborador, monto, involucrados').gte('fecha', ini).lt('fecha', fin)
  let rq = supabase.from('utensilio_rotura').select('id, fecha, cantidad, costo, total, reconocida, observacion, foto, area:area_id(nombre), utensilio:utensilio_id(nombre)')
    .eq('anulada', false).gte('fecha', ini).lt('fecha', fin)
  let sq = supabase.from('utensilio').select('id, nombre, especificacion, stock, contado_at, costo, area:area_id(nombre, orden)').eq('activo', true)
  // lo que faltó por otro motivo (se retiró, se gastó…): se anota, no se descuenta
  let oq = supabase.from('utensilio_conteo_detalle').select('utensilio_id, partes, utensilio:utensilio_id(nombre), conteo:conteo_id!inner(id, terminado_at, area:area_id(nombre))')
    .contains('partes', JSON.stringify([{ motivo: 'otro' }])).eq('conteo.estado', 'terminado').gte('conteo.terminado_at', `${ini}T00:00:00-05:00`).lt('conteo.terminado_at', `${fin}T00:00:00-05:00`)
  if (area) { oq = oq.eq('conteo.area_id', area.id); dq = dq.eq('area_id', area.id); rq = rq.eq('area_id', area.id); sq = sq.eq('area_id', area.id) }
  const [{ data: ds, error: e1 }, { data: rs, error: e2 }, { data: ss, error: e3 }, { data: os, error: e4 }] = await Promise.all([
    dq, rq.order('fecha', { ascending: false }).order('created_at', { ascending: false }), sq.order('nombre').limit(3000), oq,
  ])
  if (e1 || e2 || e3 || e4) throw e1 ?? e2 ?? e3 ?? e4
  const desc = (ds ?? []) as D[]
  const roturas = (rs ?? []) as unknown as R[]
  const otros = ((os ?? []) as unknown as O[]).sort((a, b) => b.conteo.terminado_at.localeCompare(a.conteo.terminado_at))
    .flatMap((o) => o.partes.filter((p) => p.motivo === 'otro').map((p, i) => ({ id: `${o.conteo.id}${o.utensilio_id}${i}`, fecha: o.conteo.terminado_at, area: o.conteo.area.nombre, utensilio: o.utensilio.nombre, cantidad: p.cantidad, motivo: p.explicacion })))
  const stock = ((ss ?? []) as unknown as S[]).sort((a, b) => a.area.orden - b.area.orden || a.nombre.localeCompare(b.nombre))

  // por colaborador (y área): cuántas roturas y cuánto se le descuenta
  const porPersona = new Map<string, { colaborador: string; area: string; roturas: number; monto: number }>()
  for (const d of desc) {
    const x = porPersona.get(d.colaborador_id) ?? { colaborador: d.colaborador, area: d.area, roturas: 0, monto: 0 }
    x.roturas += 1; x.monto += Number(d.monto)
    porPersona.set(d.colaborador_id, x)
  }
  const personas = [...porPersona.values()].sort((a, b) => a.area.localeCompare(b.area) || b.monto - a.monto)
  const quienes = new Map<string, D[]>()
  for (const d of desc) quienes.set(d.rotura_id, [...(quienes.get(d.rotura_id) ?? []), d])
  const totalDescuento = personas.reduce((s, p) => s + p.monto, 0)
  const totalRoturas = roturas.reduce((s, r) => s + Number(r.total), 0)
  const sinCosto = roturas.filter((r) => r.costo === null).length

  const abierto = mesAbierto(mes, hoy)
  const titulo = area ? area.nombre : 'Todas las áreas'
  const [a, m] = mesSiguiente(mes).split('-')
  const cierre = `2 de ${MESES[Number(m) - 1].toLowerCase()} de ${a}`

  return (
    <>
      <PageHeader title={`Reporte del mes · ${titulo}`}
        actions={<>
          <ReportExport archivo={`Utensilios_${titulo.replace(/\s+/g, '_')}_${mes}`} hojas={[
            { nombre: 'Descuentos', filas: personas.map((p) => ({ 'Área': p.area, Colaborador: p.colaborador, Roturas: p.roturas, 'Total a descontar (S/)': Math.round(p.monto * 100) / 100 })) },
            { nombre: 'Roturas', filas: roturas.map((r) => ({
              Fecha: fmtDate(r.fecha), 'Área': r.area.nombre, Utensilio: r.utensilio.nombre, Cantidad: r.cantidad,
              'Costo unitario (S/)': r.costo, 'Total (S/)': Number(r.total), 'Reconocida': r.reconocida ? 'Sí' : 'No',
              Involucrados: (quienes.get(r.id) ?? []).map((q) => q.colaborador).join(', '),
              'Cada uno (S/)': quienes.get(r.id)?.[0] ? Number(quienes.get(r.id)![0].monto) : null, 'Observación': r.observacion,
            })) },
            { nombre: 'Sin descuento', filas: otros.map((o) => ({ Fecha: fmtDate(o.fecha), 'Área': o.area, Utensilio: o.utensilio, Cantidad: o.cantidad, Motivo: o.motivo })) },
            { nombre: 'Stock', filas: stock.map((s) => ({ 'Área': s.area.nombre, Utensilio: s.nombre, 'Especificación': s.especificacion,
              Stock: s.contado_at ? s.stock : null, 'Último conteo': s.contado_at ? fmtDate(s.contado_at) : 'Sin contar', 'Costo (S/)': s.costo })) },
          ]} />
          <PrintButton />
        </>}
      />
      {!jefe && <ChipsArea areas={areas} actual={area?.id ?? null} ruta="/utensilios/reporte" todas extra={`&mes=${mes}`} />}
      <FilterBar>
        {!jefe && <input type="hidden" name="area" value={area?.id ?? 'todas'} />}
        <FilterField label="Mes"><input type="month" name="mes" defaultValue={mes} max={hoy.slice(0, 7)} className="field" /></FilterField>
      </FilterBar>

      <div className="mb-4">
        {abierto
          ? <Note>{nombreMes(mes)} sigue abierto hasta el {cierre}: los montos pueden cambiar.</Note>
          : <Note>{nombreMes(mes)} está cerrado: estos montos ya son los del descuento.</Note>}
      </div>
      {sinCosto > 0 && <div className="mb-4"><Note tone="warn">{sinCosto} rotura(s) sin precio: no se descuentan hasta que el utensilio tenga precio.</Note></div>}

      <Section icon={BadgeMinus} title={`Descuentos · ${nombreMes(mes)}`} className="mb-5" bodyClassName="p-0"
        stats={[{ label: 'Total a descontar', value: fmtSoles(totalDescuento) }]}>
        {personas.length ? (
          <Table>
            <thead><tr>{!area && <Th>Área</Th>}<Th>Colaborador</Th><Th right>Roturas</Th><Th right>Total a descontar</Th></tr></thead>
            <tbody>
              {personas.map((p) => (
                <tr key={p.area + p.colaborador}>
                  {!area && <Td className="text-xs">{p.area}</Td>}
                  <Td className="font-semibold">{p.colaborador}</Td>
                  <Td right>{fmtInt(p.roturas)}</Td>
                  <Td right className="font-bold">{fmtSoles(p.monto)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : <EmptyState title="Sin descuentos en el mes" />}
      </Section>

      <Section icon={GlassWater} title="Roturas" bodyClassName="p-0"
        stats={[{ label: 'Roturas', value: fmtInt(roturas.length) }, { label: 'Pérdida', value: fmtSoles(totalRoturas) }]}>
        {roturas.length ? (
          <Table>
            <thead><tr><Th>Fecha</Th>{!area && <Th>Área</Th>}<Th>Utensilio</Th><Th right>Cant.</Th><Th right>Total</Th><Th>Responsables</Th>{jefe && abierto && <Th className="no-print" />}</tr></thead>
            <tbody>
              {roturas.map((r) => {
                const q = quienes.get(r.id) ?? []
                        return (
                  <tr key={r.id}>
                    <Td className="tabular">{fmtDate(r.fecha)}</Td>
                    {!area && <Td className="text-xs">{r.area.nombre}</Td>}
                    <Td className="font-semibold">{r.utensilio.nombre}</Td>
                    <Td right>{fmtInt(r.cantidad)}</Td>
                    <Td right className="font-semibold">{r.costo === null ? <Badge tone="amber">Sin precio</Badge> : fmtSoles(r.total)}</Td>
                    <Td className="max-w-72 text-xs">{q.map((x) => x.colaborador).join(', ')}</Td>
                    {jefe && abierto && (
                      <Td className="no-print">
                        <ActionForm action={anularRotura}>
                          <input type="hidden" name="id" value={r.id} />
                          <SubmitButton size="sm" variant="danger" confirm={`¿Anular la rotura de ${r.cantidad} ${r.utensilio.nombre}? Se quita el descuento.`}>Anular</SubmitButton>
                        </ActionForm>
                      </Td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </Table>
        ) : <EmptyState title="Sin roturas en el mes" />}
      </Section>

      {otros.length > 0 && (
        <Section icon={PackageMinus} title="Faltantes sin descuento" className="mt-5" bodyClassName="p-0" stats={[{ label: 'Cantidad', value: fmtInt(otros.reduce((s, o) => s + o.cantidad, 0)) }]}>
          <Table>
            <thead><tr><Th>Fecha</Th>{!area && <Th>Área</Th>}<Th>Utensilio</Th><Th right>Cant.</Th><Th>Motivo</Th></tr></thead>
            <tbody>
              {otros.map((o) => (
                <tr key={o.id}>
                  <Td className="tabular">{fmtDate(o.fecha)}</Td>
                  {!area && <Td className="text-xs">{o.area}</Td>}
                  <Td className="font-semibold">{o.utensilio}</Td>
                  <Td right>{fmtInt(o.cantidad)}</Td>
                  <Td className="max-w-72 text-xs">{o.motivo}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Section>
      )}

    </>
  )
}
