'use client'

import { useState, useTransition } from 'react'
import { LoaderCircle, Printer, ShoppingBasket } from 'lucide-react'
import { toast } from 'sonner'
import { cantidadDe, claveItem, nombreUnidad, otraUnidad, sinPrecio, sumaTotal, UNIDADES_PRECIO, type DatosPedido, type ItemPedido } from '@/lib/pedidos'
import { fmtDate, fmtInt, fmtSoles } from '@/lib/format'
import { cn, toNumber } from '@/lib/utils'
import { ActionForm } from '@/components/action-form'
import { Select } from '@/components/select'
import { SubmitButton } from '@/components/submit-button'
import { EmptyState, Section, Table, Td, Th, btnClass } from '@/components/ui'
import { cerrarPedido, guardarPrecio } from './actions'
import { useItems } from './use-items'

const COLUMNAS = 'lg:grid-cols-[minmax(9rem,1.4fr)_6rem_6rem_14.5rem_6.5rem_minmax(8rem,1fr)_5.5rem]'

/** El pedido abierto, ya sumado de todas las áreas. Al cerrarlo se abre la hoja para imprimir. */
export function ListaDeCompras({ datos: { pedido, items }, hoy }: { datos: DatosPedido; hoy: string }) {
  return (
    <Section icon={ShoppingBasket} title={`Pedido N° ${pedido.numero}`} bodyClassName="p-0" stats={[{ label: 'Productos', value: fmtInt(items.length) }]}>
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
            <SubmitButton confirm={'¿Cerrar el pedido e imprimirlo?\nLas áreas ya no podrán cambiarlo: lo que pidan después pasa al siguiente.'}><Printer className="size-4" /> Cerrar e imprimir</SubmitButton>
          </ActionForm>
        </>
      )}
    </Section>
  )
}

/** Una compra cerrada: precio y observación de cada producto. */
export function PreciosDeCompra({ datos }: { datos: DatosPedido }) {
  const [items, cambiar] = useItems(datos.items)
  const faltan = sinPrecio(items)
  return (
    <Section icon={ShoppingBasket} title="Productos" bodyClassName="p-0"
      stats={[...(faltan ? [{ label: 'Sin precio', value: fmtInt(faltan) }] : []), { label: 'Total', value: fmtSoles(sumaTotal(items)) }]}>
      <div className={`hidden gap-3 border-b border-line bg-sand px-4 py-2 text-xs font-semibold text-muted lg:grid ${COLUMNAS}`}>
        <span>Producto</span><span className="text-right">Pedido</span><span className="text-right">Llegó</span><span>Precio</span>
        <span className="text-right">Total</span><span>Observación</span><span />
      </div>
      <ul className="divide-y divide-line">{items.map((i) => <Fila key={claveItem(i)} i={i} pedido={datos.pedido.id} cambiar={cambiar} />)}</ul>
    </Section>
  )
}

/** La hoja para el mercado: letra grande y espacio para anotar a mano. */
export function HojaDeCompra({ datos: { pedido, items } }: { datos: DatosPedido }) {
  const celda = 'border border-ink-900 p-2!'
  return (
    <section className="documento print-area hidden print:block">
      <header className="mb-3 flex items-end justify-between border-b-2 border-ink-900 pb-2">
        <div><p className="text-xl font-bold">LISTA DE COMPRAS N° {pedido.numero}</p><p>Día de la compra: <b>{fmtDate(pedido.fecha)}</b></p></div>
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

function Fila({ i, pedido, cambiar }: { i: ItemPedido; pedido: string; cambiar: (i: ItemPedido, d: Partial<ItemPedido>) => void }) {
  const guardado = { precio: i.precio === null ? '' : String(i.precio), unidad: i.precio_unidad ?? (i.ingreso ? i.ingreso_unidad : null) ?? i.unidad, observacion: i.observacion ?? '' }
  const [escrito, setEscrito] = useState<Partial<typeof guardado>>({})
  const [guardando, empezar] = useTransition()
  const v = { ...guardado, ...escrito }
  const cambio = v.precio.trim() !== guardado.precio || v.observacion.trim() !== guardado.observacion || (v.unidad !== guardado.unidad && v.precio.trim() !== '')
  // «S/ 2 de sachaculantro»: lo pedido ya es el monto, no lleva precio
  const enSoles = (i.ingreso_unidad ?? i.unidad) === 'Soles'

  function guardar() {
    const precio = toNumber(v.precio)
    if (v.precio.trim() !== '' && (precio === null || precio < 0)) { toast.error('Escriba un precio válido.'); return }
    empezar(async () => {
      const r = await guardarPrecio({ pedido, producto: i.producto_id, unidad: i.unidad }, precio, v.unidad, v.observacion)
      if (r?.error) { toast.error(r.error); return }
      cambiar(i, { precio: precio === null ? null : Math.round(precio * 100) / 100, precio_unidad: precio === null ? null : v.unidad, observacion: v.observacion.trim() || null })
      setEscrito({})
    })
  }
  const alEnter = (e: React.KeyboardEvent) => { if (e.key === 'Enter' && cambio) guardar() }

  return (
    <li className={`grid grid-cols-2 items-center gap-x-3 gap-y-2 px-4 py-3 ${COLUMNAS}`}>
      <span className="col-span-2 font-semibold break-words lg:col-span-1">{i.nombre}</span>
      <span className="text-sm tabular lg:text-right"><span className="text-xs text-muted lg:hidden">Pedido </span>{cantidadDe(i.pedido, i.unidad)}</span>
      <span className="text-right text-sm tabular"><span className="text-xs text-muted lg:hidden">Llegó </span><Llego i={i} /></span>
      <span className="col-span-2 lg:col-span-1">
        {enSoles ? <span className="text-sm text-muted">Pedido en soles</span> : (
          <span className="flex items-center gap-1.5">
            <input type="number" inputMode="decimal" step="0.01" min="0" value={v.precio} onChange={(e) => setEscrito((x) => ({ ...x, precio: e.target.value }))} onKeyDown={alEnter}
                   placeholder="S/" aria-label={`Precio de ${i.nombre}`} className="field w-24 text-right" />
            <span className="text-sm text-muted">por</span>
            <Select options={UNIDADES_PRECIO} value={v.unidad} onChange={(unidad) => setEscrito((x) => ({ ...x, unidad }))} required className="w-28" ariaLabel={`Unidad del precio de ${i.nombre}`} />
          </span>
        )}
        {otraUnidad(i) && <span className="mt-1 block text-xs font-semibold text-brand-700">Llegó en {nombreUnidad(i.ingreso_unidad!)}: ponga el precio por {nombreUnidad(i.ingreso_unidad!)}.</span>}
      </span>
      <span className={cn('order-last font-bold tabular lg:order-none lg:text-right', i.total === null && !cambio && 'max-lg:hidden')}><span className="text-xs font-normal text-muted lg:hidden">Total </span>{fmtSoles(i.total)}</span>
      <input value={v.observacion} onChange={(e) => setEscrito((x) => ({ ...x, observacion: e.target.value }))} onKeyDown={alEnter} maxLength={200}
             placeholder="Observación" aria-label={`Observación de ${i.nombre}`} className="field col-span-2 lg:col-span-1" />
      <span className={cn('order-last text-right lg:order-none', !cambio && 'max-lg:hidden')}>
        {cambio && <button type="button" disabled={guardando} onClick={guardar} className={btnClass('primary')}>{guardando ? <LoaderCircle className="size-4 animate-spin" /> : 'Guardar'}</button>}
      </span>
    </li>
  )
}

export function Llego({ i }: { i: ItemPedido }) {
  if (i.ingreso === null) return <span className="text-muted">—</span>
  if (i.ingreso === 0) return <b className="text-brand-700">No llegó</b>
  return <b className={i.ingreso_unidad === i.unidad && i.ingreso === i.pedido ? undefined : 'text-amber-700'}>{cantidadDe(i.ingreso, i.ingreso_unidad!)}</b>
}
