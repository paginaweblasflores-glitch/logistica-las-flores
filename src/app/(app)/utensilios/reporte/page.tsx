import { BadgeMinus, GlassWater, Package } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { fmtDate, fmtInt, fmtSoles, hoyLima, MESES } from '@/lib/format'
import { fotoUtensilio, mesAbierto, mesSiguiente, nombreMes } from '@/lib/utensilios'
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
  if (area) { dq = dq.eq('area_id', area.id); rq = rq.eq('area_id', area.id); sq = sq.eq('area_id', area.id) }
  const [{ data: ds, error: e1 }, { data: rs, error: e2 }, { data: ss, error: e3 }] = await Promise.all([
    dq, rq.order('fecha', { ascending: false }).order('created_at', { ascending: false }), sq.order('nombre').limit(3000),
  ])
  if (e1 || e2 || e3) throw e1 ?? e2 ?? e3
  const desc = (ds ?? []) as D[]
  const roturas = (rs ?? []) as unknown as R[]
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
        description="Roturas, descuento de cada colaborador y stock actualizado. Es el reporte que se enviaba el día 1."
        actions={<>
          <ReportExport archivo={`Utensilios_${titulo.replace(/\s+/g, '_')}_${mes}`} hojas={[
            { nombre: 'Descuentos', filas: personas.map((p) => ({ 'Área': p.area, Colaborador: p.colaborador, Roturas: p.roturas, 'Total a descontar (S/)': Math.round(p.monto * 100) / 100 })) },
            { nombre: 'Roturas', filas: roturas.map((r) => ({
              Fecha: fmtDate(r.fecha), 'Área': r.area.nombre, Utensilio: r.utensilio.nombre, Cantidad: r.cantidad,
              'Costo unitario (S/)': r.costo, 'Total (S/)': Number(r.total), 'Reconocida': r.reconocida ? 'Sí' : 'No',
              Involucrados: (quienes.get(r.id) ?? []).map((q) => q.colaborador).join(', '),
              'Cada uno (S/)': quienes.get(r.id)?.[0] ? Number(quienes.get(r.id)![0].monto) : null, 'Observación': r.observacion,
            })) },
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
          ? <Note>{nombreMes(mes)} sigue abierto: se cierra solo el {cierre}. Hasta entonces los montos pueden cambiar.</Note>
          : <Note>{nombreMes(mes)} está cerrado: estos montos ya son los del descuento.</Note>}
      </div>
      {sinCosto > 0 && <div className="mb-4"><Note tone="warn">{sinCosto} rotura(s) sin costo: el utensilio no tiene costo fijado{abierto ? ' (Logística lo fija en Utensilios por área)' : ''}.</Note></div>}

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

      <Section icon={GlassWater} title="Roturas" className="mb-5" bodyClassName="p-0"
        stats={[{ label: 'Roturas', value: fmtInt(roturas.length) }, { label: 'Pérdida', value: fmtSoles(totalRoturas) }]}>
        {roturas.length ? (
          <Table>
            <thead><tr><Th>Fecha</Th>{!area && <Th>Área</Th>}<Th>Utensilio</Th><Th right>Cant.</Th><Th right>Costo</Th><Th right>Total</Th>
              <Th>Paga</Th><Th right>Cada uno</Th><Th>Observación</Th>{jefe && abierto && <Th className="no-print" />}</tr></thead>
            <tbody>
              {roturas.map((r) => {
                const q = quienes.get(r.id) ?? []
                const foto = fotoUtensilio(r.foto)
                return (
                  <tr key={r.id}>
                    <Td className="tabular">{fmtDate(r.fecha)}</Td>
                    {!area && <Td className="text-xs">{r.area.nombre}</Td>}
                    <Td className="font-semibold">{r.utensilio.nombre}</Td>
                    <Td right>{fmtInt(r.cantidad)}</Td>
                    <Td right>{r.costo === null ? <Badge tone="amber">Sin costo</Badge> : fmtSoles(r.costo)}</Td>
                    <Td right className="font-semibold">{fmtSoles(r.total)}</Td>
                    <Td className="max-w-64 text-xs">
                      {r.reconocida ? <Badge tone="blue">Reconoció</Badge> : q.length > 1 ? <Badge tone="violet">Entre {q.length}</Badge> : null}{' '}
                      {q.map((x) => x.colaborador).join(', ')}
                    </Td>
                    <Td right>{q[0] ? fmtSoles(q[0].monto) : '—'}</Td>
                    <Td className="max-w-56 text-xs text-muted">
                      {r.observacion ?? ''}{foto && <> <a href={foto} target="_blank" rel="noreferrer" className="enlace no-print">Ver foto</a></>}
                    </Td>
                    {jefe && abierto && (
                      <Td className="no-print">
                        <ActionForm action={anularRotura}>
                          <input type="hidden" name="id" value={r.id} />
                          <SubmitButton size="sm" variant="danger" confirm={`¿Anular la rotura de ${r.cantidad} ${r.utensilio.nombre}? El stock vuelve a sumar.`}>Anular</SubmitButton>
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

      <Section icon={Package} title="Stock actualizado (hoy)" bodyClassName="p-0"
        stats={[{ label: 'Utensilios', value: fmtInt(stock.length) }, { label: 'Sin contar', value: fmtInt(stock.filter((s) => !s.contado_at).length) }]}>
        {stock.length ? (
          <Table>
            <thead><tr>{!area && <Th>Área</Th>}<Th>Utensilio</Th><Th right>Stock</Th><Th>Último conteo</Th></tr></thead>
            <tbody>
              {stock.map((s) => (
                <tr key={s.id}>
                  {!area && <Td className="text-xs">{s.area.nombre}</Td>}
                  <Td><span className="font-semibold">{s.nombre}</span>{s.especificacion && <span className="block text-xs text-muted">{s.especificacion}</span>}</Td>
                  <Td right className="font-bold">{s.contado_at ? fmtInt(s.stock) : <Badge tone="amber">Sin contar</Badge>}</Td>
                  <Td className="text-xs text-muted">{s.contado_at ? fmtDate(s.contado_at) : '—'}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : <EmptyState title="Sin utensilios" />}
      </Section>
    </>
  )
}
