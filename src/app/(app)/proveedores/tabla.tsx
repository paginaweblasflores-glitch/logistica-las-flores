'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Building2 } from 'lucide-react'
import { etiquetaComprobante } from '@/lib/proveedor-tipo'
import { fmtDate, fmtInt } from '@/lib/format'
import { cn } from '@/lib/utils'
import { FiltroColumna } from '@/components/filtro-columna'
import { ReportExport } from '@/components/report-export'
import { Badge, btnClass, EmptyState, PageHeader, Section, Table, Td, Th } from '@/components/ui'

export type FilaProveedor = { id: string; ruc: string | null; dni: string | null; direccion: string | null; forma_pedido: string | null; razon_social: string; subcategoria: string | null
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

/** `encabezado`: qué se dibuja en cada título (los filtros de la contadora); sin él, el título simple. */
export function TablaProveedores({ filas, desde = 0, encabezado }: { filas: FilaProveedor[]; desde?: number; encabezado?: (columna: number) => React.ReactNode }) {
  // con filtros, la tabla se desplaza por dentro y los encabezados quedan siempre a la vista
  const fijo = encabezado && 'sticky top-0 z-10'
  return (
    <Table className={encabezado && 'max-h-[calc(100dvh-13rem)] min-h-80 print:max-h-none'}>
      <thead><tr><Th className={fijo}>N°</Th>{COLUMNAS.map((c, k) => <Th key={c.titulo} className={fijo}>{encabezado?.(k) ?? c.titulo}</Th>)}</tr></thead>
      <tbody>
        {filas.map((p, i) => (
          <tr key={p.id} className="align-top hover:bg-canvas/60">
            <Td className="text-xs text-muted tabular">{desde + i + 1}</Td>
            {COLUMNAS.map((c) => <Td key={c.titulo} className={cn('text-xs', c.className)}>{(c.celda ? c.celda(p) : c.valor(p)) || '—'}</Td>)}
          </tr>
        ))}
        {!filas.length && <tr><Td colSpan={COLUMNAS.length + 1}><EmptyState title="Sin proveedores con ese filtro" /></Td></tr>}
      </tbody>
    </Table>
  )
}

type Filtros = Record<number, Set<string>>
const cumple = (p: FilaProveedor, filtros: Filtros, salvo?: number) =>
  Object.entries(filtros).every(([k, s]) => Number(k) === salvo || s.has(COLUMNAS[Number(k)].filtro!(p)))

/** Contabilidad: todo el directorio, con filtros de Excel en los encabezados de los documentos. El Excel baja solo lo que se ve. */
export function DirectorioContable({ proveedores }: { proveedores: FilaProveedor[] }) {
  const [filtros, setFiltros] = useState<Filtros>({})
  const filas = proveedores.filter((p) => cumple(p, filtros))
  const hayFiltros = Object.keys(filtros).length > 0

  // como en Excel: cada lista ofrece lo que queda con los filtros de las demás; los «Sin…», al final
  function valoresDe(k: number) {
    const opciones = new Set(proveedores.filter((p) => cumple(p, filtros, k)).map(COLUMNAS[k].filtro!))
    return [...opciones].sort((a, b) => Number(a.startsWith('Sin')) - Number(b.startsWith('Sin')) || a.localeCompare(b, 'es'))
  }
  function filtrar(k: number, marcados: Set<string> | null) {
    setFiltros((f) => {
      const otros = Object.fromEntries(Object.entries(f).filter(([x]) => Number(x) !== k))
      return marcados ? { ...otros, [k]: marcados } : otros
    })
  }

  return (
    <>
      <PageHeader title="Proveedores" actions={<ReportExport etiqueta="Excel" archivo="proveedores"
        hojas={[{ nombre: 'Proveedores', filas: filas.map((p) => Object.fromEntries(COLUMNAS.map((c) => [c.titulo, c.valor(p)]))) }]} />} />
      <Section icon={Building2} title="Directorio" bodyClassName="p-0"
        stats={[{ label: 'Registros', value: hayFiltros ? `${fmtInt(filas.length)} de ${fmtInt(proveedores.length)}` : fmtInt(filas.length) }]}
        actions={hayFiltros ? <button type="button" onClick={() => setFiltros({})} className={btnClass('outline', 'sm')}>Quitar filtros</button> : undefined}>
        <TablaProveedores filas={filas} encabezado={(k) => COLUMNAS[k].filtro && <FiltroColumna titulo={COLUMNAS[k].titulo} valores={() => valoresDe(k)} marcados={filtros[k] ?? null} onChange={(m) => filtrar(k, m)} />} />
      </Section>
    </>
  )
}
