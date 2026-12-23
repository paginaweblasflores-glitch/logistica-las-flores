'use client'

import { useState, useTransition } from 'react'
import { ListOrdered } from 'lucide-react'
import { toast } from 'sonner'
import { Section, Table, Td, Th } from '@/components/ui'
import { PagedTable, PagerBar } from '@/components/pager'
import { cn } from '@/lib/utils'
import { aLaDerecha, colsDetalle, filaTotal, fmtValor, TITULO_DETALLE, type Columna, type Detalle, type Fila, type FiltroDetalle, type TipoDetalle } from '@/lib/reporte'
import { leerDetalle } from './descargas'

/** filas por página de las tablas del reporte (son muchas en la misma pantalla) */
const FILAS = 10

const Cabecera = ({ cols }: { cols: Columna[] }) => <tr>{cols.map((c) => <Th key={c.k} right={aLaDerecha(c)}>{c.t}</Th>)}</tr>
const Celdas = ({ cols, fila }: { cols: Columna[]; fila: Fila }) => cols.map((c, i) => {
  const v = fila[c.k], signo = c.f === 'solesSigno' || c.f === 'pctSigno'
  return <Td key={c.k} right={aLaDerecha(c)} className={cn(i === 0 && 'font-medium', signo && Number(v) > 0 && 'text-brand-700', signo && Number(v) < 0 && 'text-leaf-600')}>{fmtValor(v, c.f)}</Td>
})

/** Tabla de un bloque del reporte, con su total. Las cortas van enteras; las largas, por páginas. */
export function TablaReporte({ cols, filas }: { cols: Columna[]; filas: Fila[] }) {
  const total = filaTotal({ cols, filas })
  const pie = total && <tr className="bg-canvas/70 font-bold">{cols.map((c) => <Td key={c.k} right={aLaDerecha(c)}>{total[c.k] === '' ? '' : fmtValor(total[c.k], c.f)}</Td>)}</tr>
  const cuerpo = filas.map((f, i) => <tr key={i}><Celdas cols={cols} fila={f} /></tr>)
  if (filas.length > FILAS) return <PagedTable inicial={FILAS} head={<Cabecera cols={cols} />} foot={pie}>{cuerpo}</PagedTable>
  return <Table><thead><Cabecera cols={cols} /></thead><tbody>{cuerpo}</tbody>{pie && <tfoot>{pie}</tfoot>}</Table>
}

/** La lista detallada: cada página se pide a la base (puede tener miles de filas). */
export function DetalleReporte({ tipo, filtro, inicial, size: size0 }: { tipo: TipoDetalle; filtro: FiltroDetalle; inicial: Detalle; size: number }) {
  const [datos, setDatos] = useState(inicial), [page, setPage] = useState(1), [size, setSize] = useState(size0)
  const [cargando, cargar] = useTransition()
  const cols = colsDetalle(tipo)
  const ir = (p: number, s = size) => cargar(async () => {
    try {
      const d = await leerDetalle(tipo, filtro, s, (p - 1) * s)
      setDatos(d); setPage(p); setSize(s)
    } catch (e) { toast.error((e as Error).message) }
  })
  if (!inicial.total) return null
  return (
    <Section icon={ListOrdered} title={TITULO_DETALLE[tipo]} className="mb-5" bodyClassName="p-0">
      <div className={cn(cargando && 'opacity-60')}><Table><thead><Cabecera cols={cols} /></thead><tbody>{datos.filas.map((f, i) => <tr key={i}><Celdas cols={cols} fila={f} /></tr>)}</tbody></Table></div>
      <PagerBar page={page} size={size} total={datos.total} onPage={(p) => ir(p)} onSize={(s) => ir(1, s)} />
    </Section>
  )
}
