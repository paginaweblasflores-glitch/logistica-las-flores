'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Building2, Plus } from 'lucide-react'
import { etiquetaComprobante } from '@/lib/proveedor-tipo'
import { fmtDate, fmtInt } from '@/lib/format'
import { contiene } from '@/lib/texto'
import { cn } from '@/lib/utils'
import { Buscador } from '@/components/buscador'
import { FiltroColumna } from '@/components/filtro-columna'
import { ReportExport } from '@/components/report-export'
import { Badge, btnClass, EmptyState, LinkButton, PageHeader, Section, Table, Td, Th } from '@/components/ui'

export type FilaProveedor = { id: string; ruc: string | null; dni: string | null; direccion: string | null; forma_pedido: string | null; razon_social: string; nombre_comercial: string | null; subcategoria: string | null
  contacto: string | null; telefono: string | null; comprobante: string | null; emite_guia: boolean; es_transportista: boolean; fecha_registro: string }

const enLineas = (t: string) => t.split(' / ').map((x, i) => <span key={i} className="block">{x}</span>)

/** `valor`: el texto que se ve y va al Excel ('' = vacío). `filtro`: las opciones de las columnas que se filtran */
const COLUMNAS: { titulo: string; valor: (p: FilaProveedor) => string; filtro?: (p: FilaProveedor) => string; celda?: (p: FilaProveedor) => React.ReactNode; className?: string }[] = [
  { titulo: 'Fecha', valor: (p) => fmtDate(p.fecha_registro), className: 'whitespace-nowrap tabular' },
  { titulo: 'Empresa / proveedor', valor: (p) => p.razon_social, className: 'text-sm', celda: (p) => <>
    <Link href={`/proveedores/${p.id}`} className="font-semibold hover:text-brand-600">{p.razon_social}</Link>
    {p.es_transportista && <Badge tone="blue" className="ml-1">Transporte</Badge>}</> },
  { titulo: 'Descripción del producto', valor: (p) => p.subcategoria ?? '' },
  { titulo: 'Comprobante', valor: (p) => etiquetaComprobante(p.comprobante) ?? '', filtro: (p) => etiquetaComprobante(p.comprobante) ?? 'Sin comprobante', className: 'whitespace-nowrap' },
  { titulo: 'RUC', valor: (p) => p.ruc ?? '', filtro: (p) => (p.ruc ? 'Con RUC' : 'Sin RUC'), className: 'tabular' },
  { titulo: 'DNI', valor: (p) => p.dni ?? '', filtro: (p) => (p.dni ? 'Con DNI' : 'Sin DNI'), className: 'tabular' },
  { titulo: 'Guía', valor: (p) => (p.emite_guia ? 'Guía' : ''), filtro: (p) => (p.emite_guia ? 'Con guía' : 'Sin guía') },
  { titulo: 'Nombre del proveedor', valor: (p) => p.contacto ?? '', celda: (p) => p.contacto && enLineas(p.contacto) },
  { titulo: 'Teléfono', valor: (p) => p.telefono ?? '', celda: (p) => p.telefono && enLineas(p.telefono), className: 'whitespace-nowrap tabular' },
  { titulo: 'Dirección fiscal', valor: (p) => p.direccion ?? '', className: 'min-w-44' },
  { titulo: 'Medio de pedido', valor: (p) => p.forma_pedido ?? '' },
]

/**
 * N°, Fecha y Empresa quedan fijas al correr la tabla a la derecha (como «inmovilizar» en Excel) y ahí se oscurecen un poco.
 * Cada una empieza donde termina la anterior, un pixel antes para que no se vea nada entre ellas. En el celular no se fijan: ocuparían toda la pantalla.
 */
const FIJAS = ['md:left-0 md:w-12 md:min-w-12', 'md:left-[47px] md:w-25 md:min-w-25', 'md:left-[146px] md:w-56 md:min-w-56 md:group-data-corrida/tabla:shadow-[6px_0_8px_-6px_rgb(0_0_0/0.18)]']
const fijaTd = (k: number) => FIJAS[k] && cn('md:sticky md:z-[5] md:bg-white md:transition-colors md:group-hover/fila:bg-canvas md:group-data-corrida/tabla:bg-sand', FIJAS[k])
const fijaTh = (k: number) => FIJAS[k] && cn('md:z-20 md:transition-colors md:group-data-corrida/tabla:bg-line', FIJAS[k])

function TablaProveedores({ filas, encabezado }: { filas: FilaProveedor[]; encabezado: (columna: number) => React.ReactNode }) {
  const [corrida, setCorrida] = useState(false)
  // la tabla se desplaza por dentro: los encabezados y las primeras columnas quedan siempre a la vista
  const th = (k: number) => cn('sticky top-0 z-10', fijaTh(k))
  return (
    <div className="group/tabla" data-corrida={corrida || undefined} onScrollCapture={(e) => setCorrida((e.target as HTMLElement).scrollLeft > 0)}>
      <Table className="max-h-[calc(100dvh-13rem)] min-h-80 lg:max-h-[calc(100dvh-11.75rem)] print:max-h-none">
        <thead><tr><Th className={th(0)}>N°</Th>{COLUMNAS.map((c, k) => <Th key={c.titulo} className={th(k + 1)}>{encabezado(k) ?? c.titulo}</Th>)}</tr></thead>
        <tbody>
          {filas.map((p, i) => (
            <tr key={p.id} className="group/fila align-top hover:bg-canvas/60">
              <Td className={cn('text-xs text-muted tabular', fijaTd(0))}>{i + 1}</Td>
              {COLUMNAS.map((c, k) => <Td key={c.titulo} className={cn('text-xs', c.className, fijaTd(k + 1))}>{(c.celda ? c.celda(p) : c.valor(p)) || '—'}</Td>)}
            </tr>
          ))}
          {!filas.length && <tr><Td colSpan={COLUMNAS.length + 1}><EmptyState title="Sin proveedores" /></Td></tr>}
        </tbody>
      </Table>
    </div>
  )
}

/** Lo buscado (`q`) y, por columna, los valores que se ven */
type Vista = { q: string; filtros: Record<number, Set<string>> }
const cumple = (p: FilaProveedor, { q, filtros }: Vista, salvo?: number) =>
  contiene(`${p.razon_social} ${p.nombre_comercial ?? ''} ${p.contacto ?? ''} ${p.subcategoria ?? ''}`, q)
  && Object.entries(filtros).every(([k, s]) => Number(k) === salvo || s.has(COLUMNAS[Number(k)].filtro!(p)))

const claveDe = (k: number) => COLUMNAS[k].titulo.toLowerCase()
function leerVista(direccion: string): Vista {
  const sp = new URLSearchParams(direccion)
  const filtros: Vista['filtros'] = {}
  COLUMNAS.forEach((c, k) => { if (c.filtro && sp.has(claveDe(k))) filtros[k] = new Set(sp.getAll(claveDe(k)).filter(Boolean)) })
  return { q: sp.get('q') ?? '', filtros }
}
function escribirVista({ q, filtros }: Vista) {
  const sp = new URLSearchParams()
  if (q.trim()) sp.set('q', q)
  // sin ningún valor marcado queda «clave=», para que siga siendo un filtro
  for (const [k, s] of Object.entries(filtros)) for (const v of s.size ? s : ['']) sp.append(claveDe(Number(k)), v)
  return sp.toString()
}

/**
 * La búsqueda y los filtros de la lista. Quedan también en la dirección: al volver de una ficha, la lista sigue igual,
 * y al abrirla desde el menú sale completa.
 */
function useVista() {
  const ruta = usePathname(), direccion = useSearchParams().toString()
  const [vista, setVista] = useState(() => leerVista(direccion))
  const [previa, setPrevia] = useState(direccion)
  const [escrita, setEscrita] = useState(direccion)   // lo último que puso esta pantalla
  if (direccion !== previa) {
    setPrevia(direccion)
    if (direccion !== escrita) { setEscrita(direccion); setVista(leerVista(direccion)) }   // la cambió otro: el menú, «volver»
  }
  const nueva = escribirVista(vista)
  useEffect(() => {
    if (nueva === escrita) return
    const t = setTimeout(() => { setEscrita(nueva); window.history.replaceState(null, '', nueva ? `${ruta}?${nueva}` : ruta) }, 250)
    return () => clearTimeout(t)
  }, [nueva, escrita, ruta])
  return [vista, setVista] as const
}

/** Todos los proveedores, con buscador y filtros de Excel en los encabezados. El Excel baja solo lo que se ve. */
export function ListaProveedores({ proveedores, puedeAgregar }: { proveedores: FilaProveedor[]; puedeAgregar: boolean }) {
  const [vista, setVista] = useVista()
  const filas = proveedores.filter((p) => cumple(p, vista))
  const hayFiltros = Object.keys(vista.filtros).length > 0

  // como en Excel: cada lista ofrece lo que queda con los filtros de las demás; los «Sin…», al final
  function valoresDe(k: number) {
    const opciones = new Set(proveedores.filter((p) => cumple(p, vista, k)).map(COLUMNAS[k].filtro!))
    return [...opciones].sort((a, b) => Number(a.startsWith('Sin')) - Number(b.startsWith('Sin')) || a.localeCompare(b, 'es'))
  }
  function filtrar(k: number, marcados: Set<string> | null) {
    setVista((v) => {
      const otros = Object.fromEntries(Object.entries(v.filtros).filter(([x]) => Number(x) !== k))
      return { ...v, filtros: marcados ? { ...otros, [k]: marcados } : otros }
    })
  }

  return (
    <>
      <PageHeader title="Proveedores" actions={<>
        <ReportExport etiqueta="Excel" archivo="proveedores"
          hojas={[{ nombre: 'Proveedores', filas: filas.map((p) => Object.fromEntries(COLUMNAS.map((c) => [c.titulo, c.valor(p)]))) }]} />
        {puedeAgregar && <LinkButton href="/proveedores/nuevo"><Plus className="size-4" /> Nuevo proveedor</LinkButton>}
      </>} />
      <Section icon={Building2} title="Lista de proveedores" bodyClassName="p-0"
        stats={[{ label: 'Registros', value: hayFiltros || vista.q.trim() ? `${fmtInt(filas.length)} de ${fmtInt(proveedores.length)}` : fmtInt(filas.length) }]}
        actions={<>
          {hayFiltros && <button type="button" onClick={() => setVista((v) => ({ ...v, filtros: {} }))} className={btnClass('outline', 'sm')}>Quitar filtros</button>}
          <Buscador valor={vista.q} onChange={(q) => setVista((v) => ({ ...v, q }))} placeholder="Empresa, nombre o producto" className="w-full sm:w-72" />
        </>}>
        <TablaProveedores filas={filas} encabezado={(k) => COLUMNAS[k].filtro && <FiltroColumna titulo={COLUMNAS[k].titulo} valores={() => valoresDe(k)} marcados={vista.filtros[k] ?? null} onChange={(m) => filtrar(k, m)} />} />
      </Section>
    </>
  )
}
