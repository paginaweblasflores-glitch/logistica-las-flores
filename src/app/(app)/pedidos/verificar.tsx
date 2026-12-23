'use client'

import { useState, useTransition } from 'react'
import { Check, LoaderCircle, Scale, X } from 'lucide-react'
import { toast } from 'sonner'
import { cantidadDe, claveItem, comoSeEscribe, nombrePedido, nombreUnidad, sumaTotal, type DatosPedido, type ItemPedido } from '@/lib/pedidos'
import { fmtInt, fmtSoles } from '@/lib/format'
import { cn, toNumber } from '@/lib/utils'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { EmptyState, Section, btnClass } from '@/components/ui'
import { darConformidad, guardarIngreso } from './actions'
import { Llego } from './compras'
import { useItems } from './use-items'

const COLUMNAS = 'lg:grid-cols-[minmax(10rem,1fr)_7rem_minmax(20rem,1.3fr)_7rem]'
/** Los dos caben en una fila del celular */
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
            <span>Producto</span><span className="text-right">Pedido</span><span>Recibido</span><span className="text-right">Precio</span>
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
  const [otra, setOtra] = useState<string | null>(null)      // escribiendo otra cantidad
  // siempre en la unidad en que se pidió (500 gramos se pesan en gramos)
  const { unidad } = comoSeEscribe(i.pedido, i.unidad)
  const [guardando, empezar] = useTransition()

  function guardar(cantidad: number, en: string) {
    empezar(async () => {
      const r = await guardarIngreso({ pedido, producto: i.producto_id, unidad: i.unidad }, cantidad, en)
      if (r?.error) { toast.error(r.error); return }
      cambiar(i, en === 'G' ? { ingreso: Math.round(cantidad) / 1000, ingreso_unidad: 'KG' } : { ingreso: Math.round(cantidad * 1000) / 1000, ingreso_unidad: en })
      setOtra(null)
    })
  }
  function guardarOtra() {
    const n = toNumber(otra)
    if (n === null || n < 0) { toast.error('Escriba la cantidad.'); return }
    guardar(n, unidad)
  }
  const escribir = () => setOtra(i.ingreso === null || i.ingreso_unidad !== i.unidad ? '' : String(unidad === 'G' ? Math.round(i.ingreso * 1000) : i.ingreso))

  return (
    <li className={`grid grid-cols-2 items-center gap-x-3 gap-y-2 px-4 py-3 ${COLUMNAS}`}>
      <span className="font-semibold break-words">{i.nombre}</span>
      <span className="text-right text-base font-bold tabular lg:text-sm">{cantidadDe(i.pedido, i.unidad)}</span>
      <span className="col-span-2 flex flex-wrap items-center gap-2 lg:col-span-1">
        {!editable ? <span className="text-sm"><span className="text-xs text-muted lg:hidden">Recibido </span><Llego i={i} /></span> : otra !== null ? <>
          <input type="number" inputMode="decimal" min="0" step="any" autoFocus value={otra} onChange={(e) => setOtra(e.target.value)}
                 onKeyDown={(e) => { if (e.key === 'Enter') guardarOtra() }} aria-label={`Recibido de ${i.nombre}`} className="field w-24 text-right" />
          <span className="text-sm font-semibold">{nombreUnidad(unidad)}</span>
          <button type="button" disabled={guardando} onClick={guardarOtra} className={btnClass('primary')}>{guardando ? <LoaderCircle className="size-4 animate-spin" /> : 'Guardar'}</button>
          <button type="button" disabled={guardando} onClick={() => setOtra(null)} title="Cancelar" className={cn(btnClass('ghost'), 'px-2.5')}><X className="size-4" /><span className="sr-only">Cancelar</span></button>
        </> : i.ingreso !== null ? <>
          <Check className="size-4 text-leaf-600" /><Llego i={i} />
          <button type="button" onClick={escribir} className="px-2 py-2 text-xs font-semibold text-brand-600">Ajustar</button>
        </> : <span className="grid w-full grid-cols-2 gap-2 lg:flex">
          <button type="button" disabled={guardando} onClick={() => guardar(i.pedido, i.unidad)} className={BOTON}>
            {guardando ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4 text-leaf-600" />} Completo
          </button>
          <button type="button" disabled={guardando} onClick={escribir} className={BOTON}>Ajustar</button>
        </span>}
      </span>
      <span className="col-span-2 text-sm tabular lg:col-span-1 lg:text-right">{i.total !== null ? <b>{fmtSoles(i.total)}</b> : <span className="text-muted">Sin precio</span>}</span>
      {i.observacion && <span className="col-span-2 text-xs text-muted lg:col-span-4">{i.observacion}</span>}
    </li>
  )
}
