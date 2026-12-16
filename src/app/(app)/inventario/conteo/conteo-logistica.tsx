import Image from 'next/image'
import Link from 'next/link'
import { Snowflake } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import type { Local } from '@/lib/session'
import { getAlmacenes } from '@/lib/queries'
import { LOGO_DOC } from '@/lib/empresa'
import { fmtDate, fmtSoles } from '@/lib/format'
import { PageHeader, Section, Table, Th, Td, Badge, EmptyState } from '@/components/ui'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { PrintButton } from '@/components/print-button'
import { IniciarConteo } from './iniciar'
import { TablaConteo, type FilaConteo } from './tabla-conteo'
import { cerrarConteo, anularConteo } from './actions'

const ZONA: Record<string, [number, string]> = {
  alimentos: [1, 'Alimentos y bebidas'], contacto: [2, 'Contacto con alimentos'], quimicos: [3, 'Limpieza y químicos'], no_alimentarios: [4, 'No alimentarios'],
}
export const SELECT_DETALLE = 'id, stock_sistema, costo_unitario, cantidad_fisica, observacion, producto:producto_id(nombre, unidad:unidad_id(codigo), categoria:categoria_id(nombre, zona), alm:producto_almacen(almacen_id, codigo))'
type Det = { id: string; stock_sistema: number; costo_unitario: number; cantidad_fisica: number | null; observacion: string | null
  producto: { nombre: string; unidad: { codigo: string }; categoria: { nombre: string; zona: string | null } | null; alm: { almacen_id: string; codigo: number | null }[] } }
export type ConteoDoc = { id: string; numero: string; almacen_id: string; fecha: string; hora: string | null; estado: string; responsable_nombre: string | null
  almacen: { nombre: string }; conteo_detalle: Det[] }
export type Negocio = { codigo: string; oc_aprobado_por: string | null; oc_elaborado_por: string | null }

/** Las filas del conteo, ordenadas como el almacén físico: zona → categoría → producto */
export function filasDe(c: ConteoDoc): FilaConteo[] {
  return c.conteo_detalle.map((d) => {
    const z = ZONA[d.producto.categoria?.zona ?? ''] ?? [5, 'Sin zona']
    return { orden: z[0], fila: { id: d.id, codigo: d.producto.alm.find((a) => a.almacen_id === c.almacen_id)?.codigo ?? null, producto: d.producto.nombre,
      unidad: d.producto.unidad.codigo, grupo: `${z[1]} · ${d.producto.categoria?.nombre ?? 'Sin categoría'}`,
      stock: Number(d.stock_sistema), precio: Number(d.costo_unitario), fisica: d.cantidad_fisica === null ? null : Number(d.cantidad_fisica), obs: d.observacion } }
  }).sort((a, b) => a.orden - b.orden || a.fila.grupo.localeCompare(b.fila.grupo, 'es') || a.fila.producto.localeCompare(b.fila.producto, 'es')).map((x) => x.fila)
}

/**
 * Un conteo como documento: en pantalla solo la tabla; al imprimir, el encabezado (logo, empresa, RUC, almacén, N°,
 * responsables) y las firmas. `acciones` van arriba y no se imprimen.
 */
export function DocumentoConteo({ c, empresa, neg, editable, acciones, nuevaPagina }: {
  c: ConteoDoc; empresa: Local | undefined; neg: Negocio | null; editable: boolean; acciones?: React.ReactNode; nuevaPagina?: boolean
}) {
  const responsable = c.responsable_nombre ?? neg?.oc_elaborado_por ?? '—'
  return (
    <section className={`documento print-area card p-4 sm:p-5 ${nuevaPagina ? 'break-before-page' : ''}`}>
      <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{c.almacen.nombre} <span className="font-mono text-xs text-muted">· {c.numero}</span></p>
          <p className="text-xs text-muted">{fmtDate(c.fecha)}{c.hora ? ` ${c.hora.slice(0, 5)}` : ''} · Responsable: {responsable}</p>
        </div>
        {acciones}
      </div>
      <header className="mb-3 hidden items-center justify-between gap-4 border-b-2 border-ink-900 pb-3 print:flex">
        <div className="flex items-center gap-3">
          <Image src={LOGO_DOC[neg?.codigo ?? 'LF'] ?? LOGO_DOC.LF} alt="" width={120} height={52} className="h-12 w-auto object-contain" />
          <div><p className="font-bold">{empresa?.razon_social ?? empresa?.nombre}</p><p className="text-xs">RUC {empresa?.ruc ?? '—'}</p></div>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold">CONTEO DE ALMACÉN</p>
          <p className="text-xs font-semibold">{c.almacen.nombre} · {c.numero}</p>
        </div>
      </header>
      <div className="mb-3 hidden grid-cols-2 gap-x-6 gap-y-1 text-xs print:grid">
        <p><b>Responsable del conteo:</b> {neg?.oc_aprobado_por ?? '________________'}</p>
        <p><b>Fecha:</b> {fmtDate(c.fecha)}{c.hora ? ` · ${c.hora.slice(0, 5)}` : ''}</p>
        <p><b>Responsable del almacén:</b> {responsable}</p>
        <p><b>Estado:</b> {c.estado === 'cerrado' ? 'Cerrado' : c.estado === 'anulado' ? 'Anulado' : 'En conteo'}</p>
      </div>
      <TablaConteo conteo={c.id} filas={filasDe(c)} editable={editable} responsable={responsable} />
      <div className="firmas mt-14 hidden grid-cols-2 gap-16 text-center text-xs print:grid">
        <div className="border-t border-ink-900 pt-1">{neg?.oc_aprobado_por ?? 'Responsable del conteo'}<br />Responsable del conteo</div>
        <div className="border-t border-ink-900 pt-1">{responsable}<br />Responsable del almacén</div>
      </div>
    </section>
  )
}

/**
 * Conteo de Logística (digital): «Iniciar conteo» congela el almacén; se llena en pantalla, el sistema saca el
 * descuento al responsable (faltante × precio) y «Cerrar conteo» ajusta el stock y lo deja en el historial.
 */
export async function ConteoLogistica({ local, locales }: { local: Local | null; locales: Local[] }) {
  const supabase = await createClient()
  const [almacenes, { data: abiertos }, { data: historial }, { data: firmas }] = await Promise.all([
    getAlmacenes(local?.id, ['almacen']),
    supabase.from('conteo').select(`id, numero, almacen_id, fecha, hora, estado, responsable_nombre, almacen:almacen_id(nombre), conteo_detalle(${SELECT_DETALLE})`)
      .eq('tipo', 'almacen').eq('estado', 'abierto').not('responsable_nombre', 'is', null).match(local ? { local_id: local.id } : {}).order('created_at'),
    supabase.from('v_conteo_logistica').select('id, numero, almacen, fecha, estado, responsable_nombre, con_diferencia, descuento')
      .neq('estado', 'abierto').match(local ? { local_id: local.id } : {}).order('created_at', { ascending: false }).limit(30),
    local ? supabase.from('local').select('codigo, oc_aprobado_por, oc_elaborado_por').eq('id', local.id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const enConteo = (abiertos ?? []) as unknown as ConteoDoc[]
  const libres = almacenes.filter((a) => !enConteo.some((c) => c.almacen_id === a.id)).map((a) => ({ id: a.id, nombre: a.nombre }))
  const neg = firmas as Negocio | null
  const empresa = locales.find((l) => l.id === local?.id)
  type H = { id: string; numero: string; almacen: string; fecha: string; estado: string; responsable_nombre: string | null; con_diferencia: number; descuento: number }

  return (
    <>
      <PageHeader title="Conteo" back={{ href: '/almacenes', label: 'Resumen de almacenes' }}
        actions={enConteo.length ? <PrintButton label="Imprimir / PDF" /> : undefined} />
      {!local && <EmptyState title="Elija el negocio arriba" />}
      {local && libres.length > 0 && <IniciarConteo almacenes={libres} responsable={neg?.oc_elaborado_por ?? ''} />}

      {enConteo.length > 0 && (
        <div className="mb-5 space-y-5">
          <p className="no-print flex items-center gap-2 text-sm font-semibold text-sky-700"><Snowflake className="size-4" />
            {enConteo.length === 1 ? `${enConteo[0].almacen.nombre} congelado` : `${enConteo.length} almacenes congelados`}: no se registran movimientos hasta cerrar o anular.</p>
          {enConteo.map((c, i) => (
            <DocumentoConteo key={c.id} c={c} empresa={empresa} neg={neg} editable nuevaPagina={i > 0}
              acciones={<div className="flex gap-2">
                <ActionForm action={anularConteo}><input type="hidden" name="conteo" value={c.id} />
                  <SubmitButton variant="ghost" confirm={`¿Anular el conteo ${c.numero}? No cambia el stock y el ${c.almacen.nombre} vuelve a registrar movimientos.`}>Anular</SubmitButton></ActionForm>
                <ActionForm action={cerrarConteo}><input type="hidden" name="conteo" value={c.id} />
                  <SubmitButton confirm={`¿Cerrar el conteo ${c.numero}? El stock quedará como lo contado, se registra el descuento y el ${c.almacen.nombre} se descongela. Ya no se podrá cambiar.`}>Cerrar conteo</SubmitButton></ActionForm>
              </div>} />
          ))}
        </div>
      )}

      {local && (
        <Section title="Historial de conteos" className="no-print">
          {(historial ?? []).length ? (
            <Table>
              <thead><tr><Th>N°</Th><Th>Almacén</Th><Th>Fecha</Th><Th>Responsable</Th><Th>Estado</Th><Th right>Con diferencia</Th><Th right>Descuento</Th></tr></thead>
              <tbody>
                {(historial as H[]).map((h) => (
                  <tr key={h.id} className="hover:bg-canvas/50">
                    <Td><Link href={`/inventario/conteo/${h.id}`} className="font-mono text-xs font-semibold text-brand-700 hover:underline">{h.numero}</Link></Td>
                    <Td>{h.almacen}</Td>
                    <Td>{fmtDate(h.fecha)}</Td>
                    <Td>{h.responsable_nombre ?? '—'}</Td>
                    <Td>{h.estado === 'cerrado' ? <Badge tone="green">Cerrado</Badge> : <Badge>Anulado</Badge>}</Td>
                    <Td right>{h.con_diferencia}</Td>
                    <Td right className="font-semibold">{h.estado === 'cerrado' ? fmtSoles(h.descuento) : '—'}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : <EmptyState title="Todavía no hay conteos cerrados" />}
        </Section>
      )}
    </>
  )
}
