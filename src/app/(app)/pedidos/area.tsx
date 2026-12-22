'use client'

import { useRef, useState, useTransition } from 'react'
import { ClipboardList, History, LoaderCircle, Plus, Star, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { cantidadDe, comoSeEscribe, nombreUnidad, UNIDADES, type DatosArea, type LineaArea, type ProductoArea } from '@/lib/pedidos'
import { fmtDate, fmtInt } from '@/lib/format'
import { toNumber } from '@/lib/utils'
import { ActionForm } from '@/components/action-form'
import { Combobox } from '@/components/combobox'
import { Select } from '@/components/select'
import { ConfirmarDialogo, SubmitButton } from '@/components/submit-button'
import { EmptyState, Section, btnClass } from '@/components/ui'
import { cambiarCantidad, crearProducto, pedir, quitarDelPedido } from './actions'

/** Primera palabra sin tildes ni plural, para avisar «ya hay parecidos» antes de crear un producto */
const raiz = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().split(/\s+/)[0].replace(/(es|s)$/, '')

export function PedidoDelArea({ datos }: { datos: DatosArea }) {
  const pedidos = new Set(datos.lineas.map((l) => l.producto_id))
  const habituales = datos.productos.filter((p) => p.mio && !pedidos.has(p.id))
  const [elegido, setElegido] = useState<{ id: string; unidad: string }>({ id: '', unidad: 'KG' })
  const cantidad = useRef<HTMLInputElement>(null)

  function elegir(id: string) {
    setElegido((x) => ({ id, unidad: datos.productos.find((p) => p.id === id)?.unidad ?? x.unidad }))
    if (id) setTimeout(() => cantidad.current?.focus(), 0)
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div className="space-y-5">
        <Section icon={Plus} title="Agregar al pedido">
          <ActionForm action={pedir} resetOnSuccess onSuccess={() => setElegido({ id: '', unidad: 'KG' })} className="grid grid-cols-2 gap-3">
            <div className="col-span-2 block"><span className="label">Producto</span>
              <ProductoPedido productos={datos.productos} valor={elegido.id} elegir={elegir} />
            </div>
            <label className="block"><span className="label">Cantidad</span>
              <input ref={cantidad} name="cantidad" type="number" inputMode="decimal" min="0.001" step="any" className="field" autoComplete="off" />
            </label>
            <label className="block"><span className="label">Unidad</span>
              <Select name="unidad" options={UNIDADES} value={elegido.unidad} onChange={(unidad) => setElegido((x) => ({ ...x, unidad }))} required />
            </label>
            <SubmitButton className="col-span-2" listo={(d) => !!d.get('producto') && !!d.get('unidad') && (toNumber(d.get('cantidad')) ?? 0) > 0}>
              <Plus className="size-4" /> Agregar
            </SubmitButton>
          </ActionForm>
        </Section>

        {habituales.length > 0 && (
          <Section icon={Star} title="Lo que suele pedir" bodyClassName="flex max-h-60 flex-wrap gap-2 overflow-y-auto p-4">
            {habituales.map((p) => (
              <button key={p.id} type="button" onClick={() => elegir(p.id)} aria-pressed={p.id === elegido.id}
                      className={btnClass(p.id === elegido.id ? 'dark' : 'outline', 'sm')}>{p.nombre}</button>
            ))}
          </Section>
        )}
      </div>

      <div className="space-y-5">
        <Section icon={ClipboardList} title="Mi pedido" stats={[{ label: 'Productos', value: fmtInt(datos.lineas.length) }]} bodyClassName="p-0">
          {datos.lineas.length
            ? <ul className="divide-y divide-line">{datos.lineas.map((l) => <Linea key={l.id} l={l} />)}</ul>
            : <EmptyState title="Todavía no ha pedido nada" />}
        </Section>

        {datos.anteriores.length > 0 && (
          <Section icon={History} title="Pedidos anteriores" bodyClassName="p-0">
            {datos.anteriores.map((a) => (
              <details key={a.id} className="border-b border-line px-5 py-3 last:border-b-0">
                <summary className="cursor-pointer text-sm font-semibold">{fmtDate(a.fecha)} <span className="font-normal text-muted">· {fmtInt(a.lineas.length)} producto(s)</span></summary>
                <ul className="mt-2 space-y-1 text-sm">
                  {a.lineas.map((l, i) => <li key={i} className="flex justify-between gap-3"><span>{l.nombre}</span><b className="tabular whitespace-nowrap">{cantidadDe(l.cantidad, l.unidad)}</b></li>)}
                </ul>
              </details>
            ))}
          </Section>
        )}
      </div>
    </div>
  )
}

/** Lista de productos de todas las áreas. Agregar uno nuevo pide confirmar: después nadie lo puede cambiar ni borrar. */
function ProductoPedido({ productos, valor, elegir }: { productos: ProductoArea[]; valor: string; elegir: (id: string) => void }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const responder = useRef<(si: boolean) => void>(() => {})
  const [mensaje, setMensaje] = useState('')

  async function agregar(nombre: string) {
    const parecidos = productos.filter((p) => raiz(p.nombre) === raiz(nombre)).slice(0, 5).map((p) => p.nombre)
    setMensaje(`¿Agregar «${nombre.toUpperCase()}» para todas las áreas?\nDespués no se puede cambiar ni borrar.${parecidos.length ? `\n\nYa hay parecidos: ${parecidos.join(', ')}. Si es uno de ellos, cancele y elíjalo.` : ''}`)
    const si = await new Promise<boolean>((r) => {
      responder.current = r
      const d = dialogo.current!
      d.addEventListener('close', () => r(false), { once: true })
      d.showModal()
    })
    return si ? crearProducto(nombre) : { error: '' }
  }
  return (
    <>
      <Combobox name="producto" options={productos} value={valor} onChange={elegir} alAgregar={agregar} required ariaLabel="Producto" />
      <ConfirmarDialogo ref={dialogo} mensaje={mensaje} aceptarTexto="Sí, agregar" onAceptar={() => { responder.current(true); dialogo.current?.close() }} />
    </>
  )
}

function Linea({ l }: { l: LineaArea }) {
  const actual = comoSeEscribe(l.cantidad, l.unidad)
  const [escrito, setEscrito] = useState<string | null>(null)      // null = sin cambios
  const [guardando, empezar] = useTransition()
  const cambio = escrito !== null && escrito.trim() !== String(actual.valor)

  function guardar() {
    const n = toNumber(escrito)
    if (n === null || !(n > 0)) { toast.error('Escriba una cantidad mayor a 0.'); return }
    empezar(async () => {
      const r = await cambiarCantidad(l.id, n, actual.unidad)
      if (r?.error) toast.error(r.error)
      else setEscrito(null)
    })
  }
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
      <span className="min-w-32 flex-1 font-semibold break-words">{l.nombre}</span>
      <span className="flex items-center gap-1.5">
        <input type="number" inputMode="decimal" min="0" step="any" value={escrito ?? String(actual.valor)} onChange={(e) => setEscrito(e.target.value)}
               onKeyDown={(e) => { if (e.key === 'Enter' && cambio) guardar() }} aria-label={`Cantidad de ${l.nombre}`} className="field w-20 text-right" />
        <span className="w-16 text-sm text-muted">{nombreUnidad(actual.unidad)}</span>
        {cambio && (
          <button type="button" disabled={guardando} onClick={guardar} className={btnClass('outline')}>
            {guardando ? <LoaderCircle className="size-3.5 animate-spin" /> : 'Guardar'}
          </button>
        )}
        <ActionForm action={quitarDelPedido}>
          <input type="hidden" name="linea" value={l.id} />
          <SubmitButton variant="ghost" className="px-2.5 text-brand-600" confirm={`¿Quitar ${l.nombre} de su pedido?`}>
            <Trash2 className="size-4" /><span className="sr-only">Quitar {l.nombre}</span>
          </SubmitButton>
        </ActionForm>
      </span>
    </li>
  )
}
