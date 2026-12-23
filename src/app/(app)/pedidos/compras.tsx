'use client'

import { useState } from 'react'
import { ShoppingBasket } from 'lucide-react'
import { cantidadDe, claveItem, codigoCompra, sinPrecio, type DatosPedido, type ItemPedido } from '@/lib/pedidos'
import { fmtDate, fmtInt } from '@/lib/format'
import { toNumber } from '@/lib/utils'
import { ActionForm } from '@/components/action-form'
import { Borrador, useBorrador } from '@/components/borrador'
import { PrintButton } from '@/components/print-button'
import { SubmitButton } from '@/components/submit-button'
import { Badge, EmptyState, PageHeader, Section, Table, Td, Th } from '@/components/ui'
import { cerrarPedido, guardarPrecios } from './actions'

const COLUMNAS = 'lg:grid-cols-[minmax(10rem,1.3fr)_8rem_9rem_minmax(12rem,1.2fr)]'

/** El pedido abierto, ya sumado de todas las áreas. Al cerrarlo pasa a «Registrar precios». */
export function ListaDeCompras({ datos: { pedido, items }, hoy }: { datos: DatosPedido; hoy: string }) {
  return (
    <Section icon={ShoppingBasket} title={`Pedido ${codigoCompra(pedido.numero)}`} bodyClassName="p-0" stats={[{ label: 'Productos', value: fmtInt(items.length) }]}>
      {!items.length ? <EmptyState title="Todavía nadie ha pedido nada" /> : (
        <>
          <Table>
            <thead><tr><Th className="w-14">Ítem</Th><Th>Producto</Th><Th right>Cantidad</Th></tr></thead>
            <tbody>{items.map((i, n) => (
              <tr key={claveItem(i)}><Td className="text-muted tabular">{n + 1}</Td><Td className="font-semibold">{i.nombre}</Td>
                <Td right className="text-base font-bold whitespace-nowrap">{cantidadDe(i.pedido, i.unidad)}</Td></tr>
            ))}</tbody>
          </Table>
          <ActionForm action={cerrarPedido} className="flex flex-wrap items-end justify-end gap-3 rounded-b-[var(--radius-card)] border-t border-line bg-sand px-5 py-4">
            <input type="hidden" name="pedido" value={pedido.id} />
            <label className="block"><span className="label">Día de la compra</span><input type="date" name="fecha" defaultValue={hoy} required className="field w-44" /></label>
            <SubmitButton confirm={'¿Cerrar el pedido?\nLas áreas ya no podrán cambiarlo: lo que pidan después pasa al siguiente.'}>Cerrar pedido</SubmitButton>
          </ActionForm>
        </>
      )}
    </Section>
  )
}

/** «Falta precio» hasta que todos los productos tienen el suyo. */
export const EstadoCompra = ({ faltan }: { faltan: number }) => (faltan ? <Badge tone="amber">Falta precio</Badge> : <Badge tone="green">Completado</Badge>)

/** Una compra cerrada: lo que se pagó por cada producto (por todo lo pedido, no por kilo) y su observación. */
export function PreciosDeCompra({ datos, borrador }: { datos: DatosPedido; borrador: string }) {
  const { pedido } = datos
  const { items } = datos
  const [guardados, setGuardados] = useState(0)
  const faltan = sinPrecio(items)
  return (
    <>
      <PageHeader title={`Compra ${codigoCompra(pedido.numero)} · ${fmtDate(pedido.fecha)}`} description={<EstadoCompra faltan={faltan} />}
        back={{ href: '/pedidos/compras', label: 'Registrar precios' }} actions={<PrintButton />} />
      <Section icon={ShoppingBasket} title="Productos" bodyClassName="p-0"
        stats={[{ label: 'Productos', value: fmtInt(items.length) }]}>
        <div className={`hidden gap-3 border-b border-line bg-sand px-4 py-2 text-xs font-semibold text-muted lg:grid ${COLUMNAS}`}>
          <span>Producto</span><span className="text-right">Pedido</span><span className="text-right">Precio pagado</span><span>Observación</span>
        </div>
        {/* al guardar se vuelve a montar con lo que quedó en la base */}
        <ActionForm key={guardados} action={guardarPrecios} onSuccess={() => setGuardados((n) => n + 1)}>
          <input type="hidden" name="pedido" value={pedido.id} />
          <Borrador clave={borrador}><CamposPrecio items={items} /></Borrador>
        </ActionForm>
      </Section>
    </>
  )
}

/** La hoja para el mercado: letra grande y espacio para anotar a mano. */
export function HojaDeCompra({ datos: { pedido, items }, hoy }: { datos: DatosPedido; hoy: string }) {
  const celda = 'border border-ink-900 p-2!'
  return (
    <section className="documento print-area hidden print:block">
      <header className="mb-3 flex items-end justify-between border-b-2 border-ink-900 pb-2">
        <div><p className="text-xl font-bold">LISTA DE COMPRAS {codigoCompra(pedido.numero)}</p><p>Día de la compra: <b>{fmtDate(pedido.fecha ?? hoy)}</b></p></div>
        <p>Productos: <b>{items.length}</b></p>
      </header>
      <table className="w-full border-collapse text-[15px]!">
        <thead><tr className="text-left">
          <th className={`${celda} w-9`} aria-label="Comprado" /><th className={celda}>Producto</th><th className={`${celda} w-32 text-right`}>Cantidad</th>
          <th className={`${celda} w-28`}>Precio</th><th className={`${celda} w-44`}>Observación</th>
        </tr></thead>
        <tbody>{items.map((i) => (
          <tr key={claveItem(i)}>
            <td className={celda}><span className="block size-4 border-2 border-ink-900" /></td><td className={`${celda} font-semibold`}>{i.nombre}</td>
            <td className={`${celda} text-right font-bold whitespace-nowrap`}>{cantidadDe(i.pedido, i.unidad)}</td><td className={celda} /><td className={celda} />
          </tr>
        ))}</tbody>
      </table>
    </section>
  )
}

type Escrito = { precio: string; observacion: string }
const guardadoDe = (i: ItemPedido): Escrito => ({ precio: i.precio === null ? '' : String(i.precio), observacion: i.observacion ?? '' })

type Cambio = { producto: string; unidad: string; precio: number | null; observacion: string }
/** Lo escrito antes de salir de la pantalla (a otra aplicación, a otro módulo) */
function recuperar(texto?: string): Record<string, Escrito> {
  try {
    return Object.fromEntries((JSON.parse(texto || '[]') as Cambio[]).map((c) => [`${c.producto}|${c.unidad}`, { precio: c.precio === null ? '' : String(c.precio), observacion: c.observacion }]))
  } catch { return {} }
}

/** Una fila por producto; se guarda todo junto cuando ninguno queda sin precio. Al servidor solo van las filas que cambiaron. */
function CamposPrecio({ items }: { items: ItemPedido[] }) {
  const guardadas = useBorrador('precios')
  const [escrito, setEscrito] = useState<Record<string, Partial<Escrito>>>(() => recuperar(guardadas))
  const valor = (i: ItemPedido) => ({ ...guardadoDe(i), ...escrito[claveItem(i)] })
  const escribir = (i: ItemPedido, d: Partial<Escrito>) => setEscrito((x) => ({ ...x, [claveItem(i)]: { ...x[claveItem(i)], ...d } }))
  const faltan = items.filter((i) => i.ingreso !== 0 && toNumber(valor(i).precio) === null).length
  const cambios = items.flatMap((i): Cambio[] => {
    const v = valor(i), precio = toNumber(v.precio), observacion = v.observacion.trim()
    return precio === i.precio && observacion === (i.observacion ?? '') ? [] : [{ producto: i.producto_id, unidad: i.unidad, precio, observacion }]
  })
  return (
    <>
      <input type="hidden" name="precios" value={JSON.stringify(cambios)} />
      <input type="hidden" name="faltan" value={faltan} />
      <ul className="divide-y divide-line">{items.map((i) => (
        <li key={claveItem(i)} className={`grid grid-cols-[1fr_8rem] items-center gap-x-3 gap-y-2 px-4 py-3 ${COLUMNAS}`}>
          <span className="font-semibold break-words">{i.nombre}<span className="block text-sm font-normal text-muted tabular lg:hidden">{cantidadDe(i.pedido, i.unidad)}</span></span>
          <span className="text-right text-sm tabular max-lg:hidden">{cantidadDe(i.pedido, i.unidad)}</span>
          <label><span className="block text-xs text-muted lg:hidden">Precio pagado</span>
            <input type="number" inputMode="decimal" step="0.01" min="0" value={valor(i).precio} onChange={(e) => escribir(i, { precio: e.target.value })}
                   aria-label={`Precio pagado por ${i.nombre}`} className="field text-right" /></label>
          <label className="max-lg:col-span-2"><span className="block text-xs text-muted lg:hidden">Observación</span>
            <input value={valor(i).observacion} onChange={(e) => escribir(i, { observacion: e.target.value })} maxLength={200}
                   aria-label={`Observación de ${i.nombre}`} className="field" /></label>
        </li>
      ))}</ul>
      <div className="flex flex-wrap items-center justify-end gap-3 rounded-b-[var(--radius-card)] border-t border-line bg-sand px-5 py-4">
        {faltan > 0 && <span className="text-sm text-muted">Falta el precio de {fmtInt(faltan)} producto(s)</span>}
        <SubmitButton listo={(d) => d.get('faltan') === '0' && d.get('precios') !== '[]'}>Guardar</SubmitButton>
      </div>
    </>
  )
}

export function Llego({ i }: { i: ItemPedido }) {
  if (i.ingreso === null) return <span className="text-muted">—</span>
  if (i.ingreso === 0) return <b className="text-brand-700">No llegó</b>
  return <b className={i.ingreso_unidad === i.unidad && i.ingreso === i.pedido ? undefined : 'text-amber-700'}>{cantidadDe(i.ingreso, i.ingreso_unidad!)}</b>
}
