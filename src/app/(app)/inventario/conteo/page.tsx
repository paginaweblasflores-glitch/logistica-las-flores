import Image from 'next/image'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAmbito, getPanel, getAlmacenActivo, getLocales } from '@/lib/session'
import { getAlmacenes } from '@/lib/queries'
import { LOGO_DOC } from '@/lib/empresa'
import { fmtDate, fmtQty, fmtSoles } from '@/lib/format'
import { sp } from '@/lib/utils'
import { PageHeader, FilterBar, FilterField, Note } from '@/components/ui'
import { Select } from '@/components/select'
import { PrintButton } from '@/components/print-button'
import { ReportExport } from '@/components/report-export'

export const metadata = { title: 'Conteo' }

type Fila = { codigo: number | null; producto: string; unidad: string; zona: string; categoria: string; stock: number; en_presentacion: string | null; ultimo_precio: number | null; unidad_precio: string | null }

/**
 * Conteo (Imprimir / PDF, A4): todos los productos de cada almacén con el stock de HOY y su último precio de compra
 * por unidad, con ✓, «Cantidad física» y «Diferencia» en blanco para contar a mano. Ordenada como el almacén físico
 * (zona → categoría → producto). Con «Todos los almacenes» (lo normal en Logística) sale una hoja por almacén:
 * al imprimir, cada almacén empieza en una página nueva; el Excel trae una pestaña por almacén.
 * No registra el conteo en el sistema: las diferencias se corrigen con «Ajustar» en Stock actual.
 */
export default async function HojaConteoPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams
  const [panel, sel, { local }, locales, supabase] = await Promise.all([getPanel(), getAlmacenActivo(), getAmbito(), getLocales(), createClient()])
  if (panel !== 'logistica' && panel !== 'almacen') notFound()
  // los almacenes que puede ver: los suyos (almacén) o los del negocio de arriba (Logística)
  const lista = panel === 'almacen' ? sel.lista.map((a) => ({ id: a.id, nombre: a.nombre })) : (await getAlmacenes(local?.id, ['almacen'])).map((a) => ({ id: a.id, nombre: a.nombre }))
  const opciones = lista.length > 1 ? [{ id: TODOS, nombre: 'Todos los almacenes' }, ...lista] : lista
  // Logística: todos por defecto; el almacenero: el suyo (el activo)
  const elegido = sp(params, 'almacen') || (panel === 'logistica' || !sel.id ? TODOS : sel.id)
  const almacenes = elegido === TODOS ? lista : lista.filter((a) => a.id === elegido)
  const categoria = sp(params, 'categoria')
  const volver = panel === 'logistica' ? { href: '/almacenes', label: 'Resumen de almacenes' } : { href: '/inventario', label: 'Stock actual' }

  if (!almacenes.length) {
    return (
      <>
        <PageHeader title="Conteo" back={volver} />
        <FilterBar>
          <FilterField label="Almacén" className="min-w-64"><Select name="almacen" options={opciones} defaultValue={elegido} placeholder="Elija el almacén" /></FilterField>
        </FilterBar>
        <Note>Elija el almacén que va a contar.</Note>
      </>
    )
  }

  // la hoja de cada almacén y los responsables del negocio: todo al mismo tiempo
  const [hojas, { data: alm }] = await Promise.all([
    Promise.all(almacenes.map(async (a) => ({ ...a, todas: ((await supabase.rpc('fn_hoja_conteo', { p_almacen: a.id })).data ?? []) as Fila[] }))),
    // los responsables (Configuración → Firmas de la orden de compra) y la empresa
    supabase.from('almacen').select('local:local_id(id, codigo, oc_elaborado_por, oc_aprobado_por)').eq('id', almacenes[0].id).maybeSingle(),
  ])
  const neg = alm?.local as unknown as Negocio | null
  const empresa = locales.find((l) => l.id === neg?.id)
  const categorias = [...new Set(hojas.flatMap((h) => h.todas.map((f) => f.categoria)))].sort((a, b) => a.localeCompare(b, 'es'))
  const conFilas = hojas.map((h) => ({ ...h, filas: categoria ? h.todas.filter((f) => f.categoria === categoria) : h.todas }))
  const ahora = new Date()
  const hoy = ahora.toLocaleDateString('en-CA', { timeZone: 'America/Lima' })
  const limpio = (t: string) => t.replace(/[^\p{L}\p{N}]+/gu, '_')
  // la plantilla en Excel: una pestaña por almacén, lo mismo que la hoja impresa, con las columnas para llenar en blanco
  const plantilla = conFilas.map((h) => ({ nombre: limpio(h.nombre.replace(/\s*—.*$/, '')) || 'Conteo', filas: h.filas.map((f, i) => ({
    'N°': i + 1, 'Cód.': f.codigo ?? '', 'Producto': f.producto, 'Zona': f.zona, 'Categoría': f.categoria, 'Unidad': f.unidad,
    'Precio unitario (S/)': f.ultimo_precio === null ? null : Number(f.ultimo_precio), 'Precio por': f.unidad_precio ?? f.unidad,
    'Stock del sistema': Number(f.stock), 'Cantidad física': null, 'Diferencia': null, 'Observación': null })) }))
  const archivo = `Conteo_${limpio(almacenes.length > 1 ? (empresa?.nombre ?? 'almacenes') : almacenes[0].nombre)}_${hoy}`

  return (
    <>
      <PageHeader title={almacenes.length > 1 ? `Conteo · ${almacenes.length} almacenes` : `Conteo · ${almacenes[0].nombre}`} back={volver}
        description="Todos los productos con el stock de este momento y su precio por unidad (kilo, litro, unidad). Descargue la plantilla o imprímala (cada almacén sale en su propia hoja), cuente y corrija las diferencias con «Ajustar» en Stock actual."
        actions={<><ReportExport archivo={archivo} hojas={plantilla} etiqueta="Descargar plantilla Excel" /><PrintButton label="Imprimir / PDF" /></>} />
      <FilterBar>
        <FilterField label="Almacén" className="min-w-64"><Select name="almacen" options={opciones} defaultValue={elegido} placeholder="Elija el almacén" /></FilterField>
        <FilterField label="Categoría" className="min-w-56"><Select name="categoria" options={categorias.map((c) => ({ id: c, nombre: c }))} defaultValue={categoria} placeholder="Todas" /></FilterField>
      </FilterBar>
      <div className="space-y-6">
        {conFilas.map((h, i) => (
          <HojaAlmacen key={h.id} nombre={h.nombre} filas={h.filas} categoria={categoria} neg={neg} empresa={empresa} ahora={ahora} nuevaPagina={i > 0} />
        ))}
      </div>
    </>
  )
}

const TODOS = 'todos'
type Negocio = { id: string; codigo: string; oc_elaborado_por: string | null; oc_aprobado_por: string | null }

/** La hoja de un almacén; desde el segundo, al imprimir empieza en una página nueva */
function HojaAlmacen({ nombre, filas, categoria, neg, empresa, ahora, nuevaPagina }: {
  nombre: string; filas: Fila[]; categoria: string; neg: Negocio | null
  empresa: { razon_social?: string | null; nombre: string; ruc?: string | null } | undefined; ahora: Date; nuevaPagina: boolean
}) {
  // agrupadas por zona → categoría (como el almacén físico)
  const grupos: { zona: string; categoria: string; filas: Fila[] }[] = []
  for (const f of filas) {
    const g = grupos.at(-1)
    if (g && g.zona === f.zona && g.categoria === f.categoria) g.filas.push(f)
    else grupos.push({ zona: f.zona, categoria: f.categoria, filas: [f] })
  }
  let n = 0
  return (
      <section className={`documento print-area hoja-conteo card mx-auto max-w-5xl p-6 text-sm sm:p-8 ${nuevaPagina ? 'break-before-page' : ''}`}>
        <header className="mb-3 flex items-center justify-between gap-4 border-b-2 border-ink-900 pb-3">
          <div className="flex items-center gap-3">
            <Image src={LOGO_DOC[neg?.codigo ?? 'LF'] ?? LOGO_DOC.LF} alt="" width={120} height={52} priority className="h-12 w-auto object-contain" />
            <div><p className="font-bold">{empresa?.razon_social ?? empresa?.nombre}</p><p className="text-xs">RUC {empresa?.ruc ?? '—'}</p></div>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold">CONTEO DE ALMACÉN</p>
            <p className="text-xs font-semibold">{nombre}{categoria ? ` · ${categoria}` : ''}</p>
          </div>
        </header>
        <div className="mb-3 grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
          <p><b>Responsable del conteo:</b> {neg?.oc_aprobado_por ?? '________________'}</p>
          <p><b>Fecha:</b> {fmtDate(ahora)}</p>
          <p><b>Responsable del almacén:</b> {neg?.oc_elaborado_por ?? '________________'}</p>
          <p><b>Hora:</b> {ahora.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' })} · stock del sistema a esta hora</p>
        </div>

        <table className="w-full border-collapse text-[11px]">
          <thead><tr className="bg-canvas">
            {['✓', 'N°', 'Cód.', 'Nombre del producto', 'Unidad', 'Precio', 'Stock del sistema', 'Cantidad física', 'Diferencia', 'Observación'].map((h) => (
              <th key={h} className={`border border-ink-900/50 px-1.5 py-1 font-semibold ${['Precio', 'Stock del sistema'].includes(h) ? 'text-right' : 'text-left'}`}>{h}</th>
            ))}
          </tr></thead>
          <tbody>
            {grupos.map((g) => [
              <tr key={`${g.zona}|${g.categoria}`}><td colSpan={10} className="border border-ink-900/50 bg-canvas/60 px-1.5 py-1 text-[10px] font-bold uppercase">{g.zona} · {g.categoria}</td></tr>,
              ...g.filas.map((f) => {
                n += 1
                return (
                  <tr key={`${f.codigo}-${f.producto}`} className="h-7">
                    <td className="w-6 border border-ink-900/50 text-center">☐</td>
                    <td className="w-8 border border-ink-900/50 px-1.5 tabular">{n}</td>
                    <td className="w-10 border border-ink-900/50 px-1.5 font-mono tabular">{f.codigo ?? '—'}</td>
                    <td className="border border-ink-900/50 px-1.5">{f.producto}</td>
                    <td className="w-12 border border-ink-900/50 px-1.5">{f.unidad}</td>
                    <td className="w-16 border border-ink-900/50 px-1.5 text-right tabular">{f.ultimo_precio === null ? '—' : fmtSoles(f.ultimo_precio)}
                      {f.ultimo_precio !== null && f.unidad_precio && f.unidad_precio !== f.unidad && <span className="block text-[9px]">por {f.unidad_precio}</span>}</td>
                    <td className="w-20 border border-ink-900/50 px-1.5 text-right font-semibold tabular">{fmtQty(f.stock)}{f.en_presentacion && <span className="block text-[9px] font-normal">{f.en_presentacion}</span>}</td>
                    <td className="w-20 border border-ink-900/50" />
                    <td className="w-16 border border-ink-900/50" />
                    <td className="w-32 border border-ink-900/50" />
                  </tr>
                )
              }),
            ])}
          </tbody>
        </table>
        <p className="mt-2 text-[10px] text-muted">{filas.length} productos{filas.length === 0 ? ' (ninguno en esta categoría)' : ''} · Precio: último precio de compra, por unidad (kilo, litro, unidad) · Diferencia = cantidad física − stock del sistema.</p>
        <div className="mt-5 text-xs">
          <p className="font-bold">Observaciones:</p>
          <div className="mt-2 space-y-5">{[1, 2, 3].map((i) => <div key={i} className="border-b border-ink-900/50" />)}</div>
        </div>
      </section>
  )
}
