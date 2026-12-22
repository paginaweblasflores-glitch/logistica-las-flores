'use client'

import { useState, useTransition } from 'react'
import { Check, LoaderCircle, Scale, X } from 'lucide-react'
import { toast } from 'sonner'
import { cantidadDe, claveItem, comoSeEscribe, nombrePedido, nombreUnidad, sumaTotal, UNIDADES, type DatosPedido, type ItemPedido } from '@/lib/pedidos'
import { fmtInt, fmtSoles } from '@/lib/format'
import { cn, toNumber } from '@/lib/utils'
import { ActionForm } from '@/components/action-form'
import { Select } from '@/components/select'
import { SubmitButton } from '@/components/submit-button'
import { EmptyState, Section, btnClass } from '@/components/ui'
import { darConformidad, guardarIngreso } from './actions'
import { Llego } from './compras'
import { useItems } from './use-items'

const COLUMNAS = 'lg:grid-cols-[minmax(10rem,1fr)_7rem_minmax(24rem,1.6fr)_9rem_6.5rem]'
/** Los tres caben en una fila del celular */
const BOTON = cn(btnClass('outline'), 'gap-1.5 px-1 text-[13px] lg:px-4 lg:text-sm')

/** Producción: pesa el TOTAL de cada producto (sin separar por área) y, cuando no falta ninguno, da su conformidad. */
export function VerificarPeso({ datos }: { datos: DatosPedido }) {
  const { pedido } = datos
  const [items, cambiar] = useItems(datos.items)
  const faltan = items.filter((i) => i.ingreso === null).length
  const editable = pedido.estado === 'cerrado'
  return (
    <Section icon={Scale} title={nombrePedido(pedido)} bodyClassName="p-0"
      stats={[...(editable ? [{ label: 'Por verificar', value: fmtInt(faltan) }] : []), { label: 'Total', value: fmtSoles(sumaTotal(items)) }]}>
      {!items.length ? <EmptyState title="Todavía nadie ha pedido nada" /> : (
        <>
          <div className={`hidden gap-3 border-b border-line bg-sand px-4 py-2 text-xs font-semibold text-muted lg:grid ${COLUMNAS}`}>
            <span>Producto</span><span className="text-right">Pedido</span><span>Llegó</span><span className="text-right">Precio</span><span className="text-right">Total</span>
          </div>
          <ul className="divide-y divide-line">{items.map((i) => <Fila key={claveItem(i)} i={i} pedido={pedido.id} editable={editable} cambiar={cambiar} />)}</ul>
          {editable && (
            <ActionForm action={darConformidad} className="flex flex-wrap items-center justify-end gap-3 rounded-b-[var(--radius-card)] border-t border-line bg-sand px-5 py-4">
              <input type="hidden" name="pedido" value={pedido.id} />
              {/* en el formulario, para que el botón se encienda al verificar el último producto */}
              <input type="hidden" name="faltan" value={faltan} />
              {faltan > 0 && <span className="text-sm text-muted">Falta verificar {fmtInt(faltan)} producto(s)</span>}
              <SubmitButton listo={(d) => d.get('faltan') === '0'} confirm={'¿Dar la conformidad?\nDespués ya no se cambia lo que llegó.'}><Check className="size-4" /> Dar conformidad</SubmitButton>
            </ActionForm>
          )}
        </>
      )}
    </Section>
  )
}

function Fila({ i, pedido, editable, cambiar }: { i: ItemPedido; pedido: string; editable: boolean; cambiar: (i: ItemPedido, d: Partial<ItemPedido>) => void }) {
  const [otra, setOtra] = useState<{ valor: string; unidad: string } | null>(null)      // escribiendo otra cantidad
  const [guardando, empezar] = useTransition()

  function guardar(cantidad: number, unidad: string) {
    empezar(async () => {
      const r = await guardarIngreso({ pedido, producto: i.producto_id, unidad: i.unidad }, cantidad, unidad)
      if (r?.error) { toast.error(r.error); return }
      cambiar(i, unidad === 'G' ? { ingreso: Math.round(cantidad) / 1000, ingreso_unidad: 'KG' } : { ingreso: Math.round(cantidad * 1000) / 1000, ingreso_unidad: unidad })
      setOtra(null)
    })
  }
  function guardarOtra() {
    const n = toNumber(otra!.valor)
    if (n === null || n < 0) { toast.error('Escriba cuánto llegó.'); return }
    guardar(n, otra!.unidad)
  }
  const escribir = () => {
    const e = i.ingreso ? comoSeEscribe(i.ingreso, i.ingreso_unidad!) : { valor: '', unidad: comoSeEscribe(i.pedido, i.unidad).unidad }
    setOtra({ valor: String(e.valor), unidad: e.unidad })
  }

  return (
    <li className={`grid grid-cols-2 items-center gap-x-3 gap-y-2 px-4 py-3 ${COLUMNAS}`}>
      <span className="font-semibold break-words">{i.nombre}</span>
      <span className="text-right text-base font-bold tabular lg:text-sm">{cantidadDe(i.pedido, i.unidad)}</span>
      <span className="col-span-2 flex flex-wrap items-center gap-2 lg:col-span-1">
        {!editable ? <span className="text-sm"><span className="text-xs text-muted lg:hidden">Llegó </span><Llego i={i} /></span> : otra ? <>
          <input type="number" inputMode="decimal" min="0" step="any" autoFocus value={otra.valor} onChange={(e) => setOtra({ ...otra, valor: e.target.value })}
                 onKeyDown={(e) => { if (e.key === 'Enter') guardarOtra() }} aria-label={`Cuánto llegó de ${i.nombre}`} className="field w-24 text-right" />
          <Select options={UNIDADES} value={otra.unidad} onChange={(unidad) => setOtra({ ...otra, unidad })} required className="w-28" ariaLabel={`Unidad en que llegó ${i.nombre}`} />
          <button type="button" disabled={guardando} onClick={guardarOtra} className={btnClass('primary')}>{guardando ? <LoaderCircle className="size-4 animate-spin" /> : 'Guardar'}</button>
          <button type="button" disabled={guardando} onClick={() => setOtra(null)} title="Cancelar" className={cn(btnClass('ghost'), 'px-2.5')}><X className="size-4" /><span className="sr-only">Cancelar</span></button>
        </> : i.ingreso !== null ? <>
          <Check className="size-4 text-leaf-600" /><Llego i={i} />
          <button type="button" onClick={escribir} className="px-2 py-2 text-xs font-semibold text-brand-600">Cambiar</button>
        </> : <span className="grid w-full grid-cols-3 gap-2 lg:flex">
          <button type="button" disabled={guardando} onClick={() => guardar(i.pedido, i.unidad)} className={BOTON}>
            {guardando ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4 text-leaf-600" />} Completo
          </button>
          <button type="button" disabled={guardando} onClick={escribir} className={BOTON}>Otra cantidad</button>
          <button type="button" disabled={guardando} onClick={() => guardar(0, i.unidad)} className={BOTON}><X className="size-4 text-brand-600" /> No llegó</button>
        </span>}
      </span>
      <span className="text-sm tabular lg:text-right">{i.precio !== null ? `${fmtSoles(i.precio)} por ${nombreUnidad(i.precio_unidad!)}` : <span className="text-muted">Sin precio</span>}</span>
      <span className="text-right font-bold tabular">{fmtSoles(i.total)}</span>
      {i.observacion && <span className="col-span-2 text-xs text-muted lg:col-span-5">{i.observacion}</span>}
    </li>
  )
}
