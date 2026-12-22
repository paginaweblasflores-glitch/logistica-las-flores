'use client'

import { useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ClipboardList, LoaderCircle, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { comoSeEscribe, nombreUnidad, UNIDADES, type DatosArea, type LineaArea, type ProductoArea } from '@/lib/pedidos'
import { fmtDate, fmtInt } from '@/lib/format'
import { toNumber } from '@/lib/utils'
import { ActionForm } from '@/components/action-form'
import { Borrador, useBorrador } from '@/components/borrador'
import { Combobox } from '@/components/combobox'
import { Select } from '@/components/select'
import { ConfirmarDialogo, SubmitButton } from '@/components/submit-button'
import { Badge, EmptyState, Section, Table, Td, Th, btnClass } from '@/components/ui'
import { cambiarCantidad, crearProducto, pedirLista, quitarDelPedido } from './actions'

/** Primera palabra sin tildes ni plural, para avisar «ya hay parecidos» antes de crear un producto */
const raiz = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().split(/\s+/)[0].replace(/(es|s)$/, '')

/** Una línea de la lista que todavía no se envía */
type Nueva = { producto: string; nombre: string; cantidad: string; unidad: string }
const leer = (json: unknown): Nueva[] => { try { const ls = JSON.parse(String(json ?? '[]')); return Array.isArray(ls) ? ls : [] } catch { return [] } }

/** El área busca, agrega y envía (como en el almacén); abajo, sus pedidos. */
export function PedidoDelArea({ datos, borrador }: { datos: DatosArea; borrador: string }) {
  const [envios, setEnvios] = useState(0)       // cada envío empieza una lista vacía
  return (
    <div className="space-y-5">
      <Section icon={Plus} title="Agregar al pedido">
        <ActionForm key={envios} action={pedirLista} onSuccess={() => setEnvios((n) => n + 1)}>
          <Borrador clave={borrador}><ListaNueva datos={datos} /></Borrador>
        </ActionForm>
      </Section>
      <MisPedidos datos={datos} />
    </div>
  )
}

const COLUMNAS = 'md:grid-cols-[2.5rem_minmax(0,1fr)_9rem_10rem_2.5rem]'

function ListaNueva({ datos }: { datos: DatosArea }) {
  const guardadas = useBorrador('lineas')
  const [lineas, setLineas] = useState<Nueva[]>(() => leer(guardadas))
  const [vuelta, setVuelta] = useState(0)       // vacía el buscador después de agregar
  const lista = useRef<HTMLUListElement>(null)

  function agregar(p: { id: string; nombre: string; unidad?: string }) {
    setVuelta((n) => n + 1)
    if (datos.lineas.some((l) => l.producto_id === p.id)) { toast.error(`${p.nombre} ya está en su pedido: ábralo en «Mi pedido» y cambie la cantidad.`); return }
    // lo último agregado va arriba, listo para escribir la cantidad
    setLineas((ls) => (ls.some((l) => l.producto === p.id) ? ls : [{ producto: p.id, nombre: p.nombre, cantidad: '', unidad: p.unidad ?? 'KG' }, ...ls]))
    setTimeout(() => lista.current?.querySelector<HTMLInputElement>(`[data-cantidad="${p.id}"]`)?.focus(), 0)
  }
  const cambiar = (id: string, d: Partial<Nueva>) => setLineas((ls) => ls.map((l) => (l.producto === id ? { ...l, ...d } : l)))

  return (
    <div className="space-y-4">
      <input type="hidden" name="lineas" value={JSON.stringify(lineas)} />
      <BuscarProducto key={vuelta} productos={datos.productos} agregar={agregar} />

      <div className="rounded-xl border border-line">
        <div className={`hidden gap-3 rounded-t-xl border-b border-line bg-sand px-4 py-2 text-xs font-semibold text-muted md:grid ${COLUMNAS}`}>
          <span>Ítem</span><span>Producto</span><span>Cantidad</span><span>Unidad</span><span />
        </div>
        {lineas.length ? (
          <ul ref={lista} className="divide-y divide-line">
            {lineas.map((l, i) => (
              <li key={l.producto} className={`grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.5rem] items-center gap-x-3 gap-y-2 px-4 py-3 ${COLUMNAS}`}>
                <span className="hidden text-sm text-muted tabular md:block">{i + 1}</span>
                <span className="col-span-3 font-semibold break-words md:col-span-1">{l.nombre}</span>
                <input data-cantidad={l.producto} type="number" inputMode="decimal" min="0.001" step="any" value={l.cantidad} autoComplete="off"
                       onChange={(e) => cambiar(l.producto, { cantidad: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
                       placeholder="Cantidad" aria-label={`Cantidad de ${l.nombre}`} className="field text-right tabular" />
                <Select options={UNIDADES} value={l.unidad} onChange={(unidad) => cambiar(l.producto, { unidad })} required ariaLabel={`Unidad de ${l.nombre}`} />
                <button type="button" onClick={() => setLineas((ls) => ls.filter((x) => x.producto !== l.producto))} aria-label={`Quitar ${l.nombre}`}
                        className="grid size-10 place-items-center rounded-lg text-muted hover:bg-brand-50 hover:text-brand-600"><Trash2 className="size-4" /></button>
              </li>
            ))}
          </ul>
        ) : <p className="px-4 py-8 text-center text-sm text-muted">Aún no hay productos. Use el buscador para agregarlos.</p>}
      </div>

      <div className="flex justify-end">
        <SubmitButton className="max-md:w-full" confirm="¿Enviar el pedido a Compras?"
          listo={(d) => { const ls = leer(d.get('lineas')); return ls.length > 0 && ls.every((l) => (toNumber(l.cantidad) ?? 0) > 0 && !!l.unidad) }}>Enviar a Compras</SubmitButton>
      </div>
    </div>
  )
}

/** Lista de productos de todas las áreas. Agregar uno nuevo pide confirmar: después nadie lo puede cambiar ni borrar. */
function BuscarProducto({ productos, agregar }: { productos: ProductoArea[]; agregar: (p: { id: string; nombre: string; unidad?: string }) => void }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const responder = useRef<(si: boolean) => void>(() => {})
  const nuevo = useRef<{ id: string; nombre: string } | null>(null)
  const [mensaje, setMensaje] = useState('')

  async function crear(nombre: string) {
    const parecidos = productos.filter((p) => raiz(p.nombre) === raiz(nombre)).slice(0, 5).map((p) => p.nombre)
    setMensaje(`¿Agregar «${nombre.toUpperCase()}» para todas las áreas?\nDespués no se puede cambiar ni borrar.${parecidos.length ? `\n\nYa hay parecidos: ${parecidos.join(', ')}. Si es uno de ellos, cancele y elíjalo.` : ''}`)
    const si = await new Promise<boolean>((r) => {
      responder.current = r
      const d = dialogo.current!
      d.addEventListener('close', () => r(false), { once: true })
      d.showModal()
    })
    if (!si) return { error: '' }
    const r = await crearProducto(nombre)
    if (!('error' in r)) nuevo.current = r
    return r
  }
  function elegir(id: string) {
    const p = productos.find((x) => x.id === id) ?? (nuevo.current?.id === id ? nuevo.current : null)
    if (p) agregar(p)
  }
  return (
    <div>
      <span className="label">Buscar producto</span>
      <Combobox options={productos} value="" onChange={elegir} alAgregar={crear} ariaLabel="Buscar producto" />
      <ConfirmarDialogo ref={dialogo} mensaje={mensaje} aceptarTexto="Sí, agregar" onAceptar={() => { responder.current(true); dialogo.current?.close() }} />
    </div>
  )
}

/** El pedido abierto y los anteriores: la fila lleva al detalle. */
function MisPedidos({ datos }: { datos: DatosArea }) {
  const router = useRouter()
  const pedidos = [
    ...(datos.lineas.length ? [{ id: 'abierto', nombre: 'Pedido actual', productos: datos.lineas.length }] : []),
    ...datos.anteriores.map((a) => ({ id: a.id, nombre: fmtDate(a.fecha), productos: a.lineas.length })),
  ]
  return (
    <Section icon={ClipboardList} title="Mi pedido" bodyClassName="p-0">
      {pedidos.length ? (
        <Table>
          <thead><tr><Th>Pedido</Th><Th right>Productos</Th><Th>Estado</Th></tr></thead>
          <tbody>{pedidos.map((p) => (
            <tr key={p.id} onClick={() => router.push(`/pedidos?p=${p.id}`)} className="cursor-pointer hover:bg-canvas/60">
              <Td className="py-3"><Link href={`/pedidos?p=${p.id}`} onClick={(e) => e.stopPropagation()} className="enlace">{p.nombre}</Link></Td>
              <Td right>{fmtInt(p.productos)}</Td>
              <Td>{p.id === 'abierto' ? <Badge tone="amber">Abierto</Badge> : <Badge tone="green">Cerrado</Badge>}</Td>
            </tr>
          ))}</tbody>
        </Table>
      ) : <EmptyState title="Todavía no ha pedido nada" />}
    </Section>
  )
}

/** El pedido abierto a detalle: se corrige la cantidad o se quita, hasta que Compras lo cierre. */
export function PedidoActual({ lineas }: { lineas: LineaArea[] }) {
  return (
    <Section icon={ClipboardList} title="Productos" stats={[{ label: 'Productos', value: fmtInt(lineas.length) }]} bodyClassName="p-0">
      {lineas.length ? <ul className="divide-y divide-line">{lineas.map((l) => <Linea key={l.id} l={l} />)}</ul> : <EmptyState title="Su pedido está vacío" />}
    </Section>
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
