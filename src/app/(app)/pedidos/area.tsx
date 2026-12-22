'use client'

import { useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { cantidadDe, UNIDADES, type DatosArea, type ProductoArea } from '@/lib/pedidos'
import { toNumber } from '@/lib/utils'
import { ActionForm } from '@/components/action-form'
import { Borrador, useBorrador } from '@/components/borrador'
import { Combobox } from '@/components/combobox'
import { Select } from '@/components/select'
import { ConfirmarDialogo, SubmitButton } from '@/components/submit-button'
import { Section } from '@/components/ui'
import { crearProducto, pedirLista } from './actions'
import { avisoProductoNuevo } from './producto-nuevo'

/** Una línea de la lista que todavía no se envía */
type Nueva = { producto: string; nombre: string; cantidad: string; unidad: string }
const leer = (json: unknown): Nueva[] => { try { const ls = JSON.parse(String(json ?? '[]')); return Array.isArray(ls) ? ls : [] } catch { return [] } }

/** El área busca, agrega y envía (como en el almacén). Lo enviado queda en su Historial. */
export function PedidoDelArea({ datos, borrador }: { datos: DatosArea; borrador: string }) {
  const [envios, setEnvios] = useState(0)       // cada envío empieza una lista vacía
  return (
    <Section icon={Plus} title="Agregar al pedido">
      <ActionForm key={envios} action={pedirLista} onSuccess={() => setEnvios((n) => n + 1)}>
        <Borrador clave={borrador}><ListaNueva datos={datos} /></Borrador>
      </ActionForm>
    </Section>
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
    // lo último agregado va arriba, listo para escribir la cantidad
    setLineas((ls) => (ls.some((l) => l.producto === p.id) ? ls : [{ producto: p.id, nombre: p.nombre, cantidad: '', unidad: p.unidad ?? 'KG' }, ...ls]))
    setTimeout(() => lista.current?.querySelector<HTMLInputElement>(`[data-cantidad="${p.id}"]`)?.focus(), 0)
  }
  // lo que ya envió al pedido abierto: lo nuevo se suma, así que se avisa para que no pida dos veces lo mismo
  const enviado = (id: string) => datos.lineas.filter((l) => l.producto_id === id).map((l) => cantidadDe(l.cantidad, l.unidad)).join(' + ')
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
                <span className="col-span-3 font-semibold break-words md:col-span-1">{l.nombre}
                  {enviado(l.producto) && <span className="block text-xs text-amber-700">Ya pidió {enviado(l.producto)}: esto se suma</span>}</span>
                <input data-cantidad={l.producto} type="number" inputMode="decimal" min="0.001" step="any" value={l.cantidad} autoComplete="off"
                       onChange={(e) => cambiar(l.producto, { cantidad: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
                       placeholder="Cantidad" aria-label={`Cantidad de ${l.nombre}`} className="field text-right tabular md:placeholder:text-transparent" />
                <Select options={UNIDADES} value={l.unidad} onChange={(unidad) => cambiar(l.producto, { unidad })} required ariaLabel={`Unidad de ${l.nombre}`} />
                <button type="button" onClick={() => setLineas((ls) => ls.filter((x) => x.producto !== l.producto))} aria-label={`Quitar ${l.nombre}`}
                        className="grid size-10 place-items-center rounded-lg text-muted hover:bg-brand-50 hover:text-brand-600"><Trash2 className="size-4" /></button>
              </li>
            ))}
          </ul>
        ) : <p className="px-4 py-8 text-center text-sm text-muted">Aún no hay productos. Use el buscador para agregarlos.</p>}
      </div>

      <div className="flex justify-end">
        <SubmitButton className="max-md:w-full" confirm={'¿Enviar el pedido a Compras?\nDespués no se puede cambiar ni quitar.'}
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
    setMensaje(avisoProductoNuevo(productos, nombre))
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

