'use client'

import Link from 'next/link'
import { ListOrdered } from 'lucide-react'
import { Buscador } from '@/components/buscador'
import { FiltroColumna } from '@/components/filtro-columna'
import { usePagina } from '@/components/pager'
import { Select } from '@/components/select'
import { Badge, EmptyState, Section, Table, Td, Th } from '@/components/ui'
import { fmtDate, fmtInt, fmtPct, fmtSoles } from '@/lib/format'
import { contiene } from '@/lib/texto'
import { leerFiltro, ponerEn, ponerFiltro, useEnDireccion } from '@/lib/use-en-direccion'
import { cn } from '@/lib/utils'

export type PrecioProducto = { producto_id: string; codigo: string; producto: string; unidad: string; categoria: string | null; compras: number; precio_min: number; precio_max: number
  precio_promedio: number; precio_actual: number; ultima_compra: string; variacion_pct: number | null }

const ORDENES = {
  variacion: { nombre: 'Mayor variación', comparar: (a: PrecioProducto, b: PrecioProducto) => Number(b.variacion_pct ?? -Infinity) - Number(a.variacion_pct ?? -Infinity) || 0 },
  reciente: { nombre: 'Compra más reciente', comparar: (a: PrecioProducto, b: PrecioProducto) => b.ultima_compra.localeCompare(a.ultima_compra) },
  nombre: { nombre: 'Nombre', comparar: (a: PrecioProducto, b: PrecioProducto) => a.producto.localeCompare(b.producto, 'es') },
}
type Orden = keyof typeof ORDENES
type Vista = { q: string; orden: Orden; categorias: Set<string> | null }

const leer = (sp: URLSearchParams): Vista => {
  const orden = sp.get('orden') ?? ''
  return { q: sp.get('q') ?? '', orden: orden in ORDENES ? orden as Orden : 'variacion', categorias: leerFiltro(sp, 'categoria') }
}
function poner(sp: URLSearchParams, { q, orden, categorias }: Vista) {
  ponerEn(sp, 'q', q); ponerEn(sp, 'orden', orden === 'variacion' ? '' : orden); ponerFiltro(sp, 'categoria', categorias)
}
const categoriaDe = (e: PrecioProducto) => e.categoria ?? 'Sin categoría'
/** los títulos quedan a la vista al bajar; en el celular no: moverse dentro de la tabla con el dedo incomoda */
const FIJO = 'md:sticky md:top-0 md:z-10'

/** Lista general de precios: se busca, se filtra y se ordena al momento. Clic en un producto → su historial. */
export function ListaPrecios({ precios, umbral }: { precios: PrecioProducto[]; umbral: number }) {
  const [vista, setVista] = useEnDireccion(leer, poner)
  const buscados = precios.filter((e) => contiene(`${e.producto} ${e.codigo}`, vista.q))
  const filas = buscados.filter((e) => !vista.categorias || vista.categorias.has(categoriaDe(e))).sort(ORDENES[vista.orden].comparar)
  const { visibles, barra, irA } = usePagina(filas)
  const cambiar = (v: Partial<Vista>) => { irA(1); setVista((x) => ({ ...x, ...v })) }
  // la ficha lleva la búsqueda, para volver a la lista tal como estaba
  const enlace = (id: string) => { const sp = new URLSearchParams({ producto: id }); poner(sp, vista); return `/precios?${sp}` }
  const filtroCategoria = (
    <FiltroColumna titulo="Categoría" valores={() => [...new Set(buscados.map(categoriaDe))].sort((a, b) => a.localeCompare(b, 'es'))}
      marcados={vista.categorias} onChange={(categorias) => cambiar({ categorias })} />
  )
  return (
    <Section icon={ListOrdered} title="Lista general de precios" bodyClassName="p-0"
      stats={[{ label: 'Productos', value: filas.length < precios.length ? `${fmtInt(filas.length)} de ${fmtInt(precios.length)}` : fmtInt(precios.length) },
        // en rojo los que subieron más que el umbral (se cambia en Configuración)
        { label: 'Alerta desde', value: <span title="Se resaltan en rojo los productos cuyo precio subió más que este porcentaje. Se cambia en Configuración.">{fmtPct(umbral)}</span> }]}
      actions={<>
        <span className="text-sm md:hidden">{filtroCategoria}</span>
        <Select value={vista.orden} onChange={(v) => cambiar({ orden: v as Orden })} required ariaLabel="Ordenar por" className="h-9 w-48"
          options={Object.entries(ORDENES).map(([id, o]) => ({ id, nombre: o.nombre }))} />
        <Buscador valor={vista.q} onChange={(q) => cambiar({ q })} placeholder="Producto o código" />
      </>}>
      {filas.length ? (
        <>
          <Table className="md:max-h-[calc(100dvh-14.5rem)] md:min-h-72 print:max-h-none">
            <thead><tr><Th className={FIJO}>Producto</Th><Th className={cn(FIJO, 'hidden md:table-cell')}>{filtroCategoria}</Th><Th right className={FIJO}>Vigente</Th><Th right className={FIJO}>Mín.</Th>
              <Th right className={FIJO}>Máx.</Th><Th right className={FIJO}>Promedio</Th><Th right className={FIJO}>Variación</Th><Th right className={FIJO}>Compras</Th><Th className={FIJO}>Última</Th></tr></thead>
            <tbody>{visibles.map((e) => (
              <tr key={e.producto_id} className="hover:bg-canvas/60">
                <Td><Link href={enlace(e.producto_id)} className="font-medium hover:text-brand-600">{e.producto}</Link>
                  <span className="block text-xs text-muted">{e.codigo}<span className="md:hidden"> · {categoriaDe(e)}</span></span></Td>
                <Td className="hidden text-xs md:table-cell">{categoriaDe(e)}</Td>
                <Td right className="font-semibold">{fmtSoles(e.precio_actual)}<span className="text-xs font-normal text-muted"> /{e.unidad}</span></Td>
                <Td right className="text-muted">{fmtSoles(e.precio_min)}</Td><Td right className="text-muted">{fmtSoles(e.precio_max)}</Td><Td right>{fmtSoles(e.precio_promedio)}</Td>
                <Td right>{e.variacion_pct === null ? '—' : <Badge tone={e.variacion_pct > umbral ? 'red' : e.variacion_pct > 0 ? 'amber' : 'green'}>{e.variacion_pct > 0 ? '▲' : '▼'} {fmtPct(Math.abs(e.variacion_pct))}</Badge>}</Td>
                <Td right>{e.compras}</Td><Td className="text-xs tabular">{fmtDate(e.ultima_compra)}</Td>
              </tr>
            ))}</tbody>
          </Table>
          {barra}
        </>
      ) : precios.length ? <EmptyState title="Ningún producto con esa búsqueda" />
        : <EmptyState title="Aún no hay precios" description="Los precios se registran al recibir compras." />}
    </Section>
  )
}
