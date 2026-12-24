'use client'

import { memo, useCallback, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { LoaderCircle, Plus, Trash2, UtensilsCrossed } from 'lucide-react'
import { toast } from 'sonner'
import { ProductoFoto } from '@/components/producto-foto'
import { Buscador } from '@/components/buscador'
import { btnClass, EmptyState, LinkButton, Section } from '@/components/ui'
import { ConfirmarDialogo } from '@/components/submit-button'
import { fmtDate, fmtInt, fmtSoles } from '@/lib/format'
import { contiene } from '@/lib/texto'
import { useBusqueda } from '@/lib/use-en-direccion'
import { cn } from '@/lib/utils'
import { darDeBajaEnLista, guardarCantidadEnLista, guardarPrecioEnLista } from './actions'

export type UtensilioLista = { id: string; nombre: string; especificacion: string | null; marca: string | null; ubicacion: string | null
  foto: string | null; costo: number | null; stock: number; contado_at: string | null }

const COLUMNAS = 'md:grid-cols-[minmax(9rem,1.3fr)_minmax(7rem,1fr)_7rem_10.5rem_10rem_5.5rem]'

/**
 * Lista de utensilios del área. Una sola lista para computadora y celular (antes se dibujaba dos veces), y cada
 * guardado responde al instante: solo cambia la fila, sin volver a cargar la página.
 */
export function ListaUtensilios({ titulo, lista: todos, precioEditable, agregar }: { titulo: string; lista: UtensilioLista[]; precioEditable: boolean; agregar: string }) {
  const [q, setQ] = useBusqueda()
  const [quitados, setQuitados] = useState<Set<string>>(new Set())
  const [baja, setBaja] = useState<UtensilioLista | null>(null)
  const [quitando, empezar] = useTransition()
  const lista = todos.filter((u) => !quitados.has(u.id))
  const buscados = new Set(lista.filter((u) => contiene(u.nombre, q)).map((u) => u.id))
  const dialogo = useRef<HTMLDialogElement>(null)
  // el mismo modal de confirmar de todo el sistema
  const pedirBaja = useCallback((u: UtensilioLista) => { setBaja(u); dialogo.current?.showModal() }, [])

  function confirmarBaja() {
    const u = baja
    if (!u) return
    empezar(async () => {
      const r = await darDeBajaEnLista(u.id)
      if (r?.error) { toast.error(r.error); return }
      setQuitados((x) => new Set(x).add(u.id))
      dialogo.current?.close()
      setBaja(null)
      toast.success(`${u.nombre} dado de baja.`)
    })
  }

  return (
    <Section icon={UtensilsCrossed} title={titulo} bodyClassName="p-0"
      stats={[{ label: 'Utensilios', value: fmtInt(buscados.size) }, { label: 'Sin cantidad', value: fmtInt(lista.filter((u) => buscados.has(u.id) && !u.contado_at).length) }]}
      actions={<Buscador valor={q} onChange={setQ} placeholder="Buscar utensilio" />}>
      <div className={`hidden gap-3 border-b border-line bg-sand px-4 py-2 text-xs font-semibold text-muted md:grid ${COLUMNAS}`}>
        <span>Utensilio</span><span>Especificación</span><span>Ubicación</span><span className="text-right">Cantidad</span>
        <span className="text-right">Precio</span><span />
      </div>
      <ul className="divide-y divide-line">
        {lista.map((u) => (
          // lo que no coincide solo se oculta: así no se pierde un precio a medio escribir ni lo recién guardado
          // la clave lleva los datos: si cambian en el servidor (p. ej. desde «Editar»), la fila toma los nuevos
          <Fila key={`${u.id}|${u.stock}|${u.contado_at}|${u.costo}|${u.nombre}|${u.especificacion}|${u.marca}|${u.ubicacion}|${u.foto}`} inicial={u} precioEditable={precioEditable} pedirBaja={pedirBaja} oculta={!buscados.has(u.id)} />
        ))}
      </ul>
      {!buscados.size && (lista.length ? <EmptyState title="Ningún utensilio con ese nombre" />
        : <EmptyState title="Sin utensilios" action={<LinkButton href={agregar}><Plus className="size-4" /> Agregar utensilio</LinkButton>} />)}

      <ConfirmarDialogo ref={dialogo} peligro ocupado={quitando} onAceptar={confirmarBaja} aceptarTexto="Dar de baja"
        mensaje={`¿Dar de baja «${baja?.nombre ?? ''}»?\nDeja de salir en la lista y el conteo. Sus roturas ya registradas se conservan.`} />
    </Section>
  )
}

/** Una fila. Memo: al guardar en otra fila, esta no se vuelve a dibujar. */
const Fila = memo(function Fila({ inicial, precioEditable, pedirBaja, oculta }: {
  inicial: UtensilioLista; precioEditable: boolean; pedirBaja: (u: UtensilioLista) => void; oculta: boolean
}) {
  const [u, setU] = useState(inicial)
  const [cant, setCant] = useState('')
  const [precio, setPrecio] = useState(inicial.costo === null ? '' : String(inicial.costo))
  const [guardandoCant, empezarCant] = useTransition()
  const [guardandoPrecio, empezarPrecio] = useTransition()
  const precioCambio = precio.trim() !== (u.costo === null ? '' : String(u.costo))

  function guardarCantidad() {
    const n = Number(cant)
    if (cant.trim() === '' || !Number.isInteger(n) || n < 0) { toast.error('La cantidad debe ser un número entero (0 o más).'); return }
    empezarCant(async () => {
      const r = await guardarCantidadEnLista(u.id, n)
      if (r?.error) { toast.error(r.error); return }
      setU((x) => ({ ...x, stock: n, contado_at: new Date().toISOString() }))
      setCant('')
    })
  }
  function guardarPrecio() {
    const v = precio.trim() === '' ? null : Number(precio)
    if (v !== null && !(v >= 0)) { toast.error('Escriba un precio válido.'); return }
    empezarPrecio(async () => {
      const r = await guardarPrecioEnLista(u.id, v)
      if (r?.error) { toast.error(r.error); return }
      const nuevo = v === null ? null : Math.round(v * 100) / 100
      setU((x) => ({ ...x, costo: nuevo }))
      setPrecio(nuevo === null ? '' : String(nuevo))
    })
  }

  return (
    <li className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3', COLUMNAS, oculta && 'hidden')}>
      <span className="col-span-2 flex min-w-0 items-center gap-3 md:col-span-1">
        <ProductoFoto src={u.foto} alt={u.nombre} size="md" />
        <span className="min-w-0">
          <span className="block font-semibold break-words text-ink-900">{u.nombre}</span>
          {u.marca && <span className="block text-xs text-muted">{u.marca}</span>}
          {/* celular: especificación y ubicación debajo del nombre */}
          {(u.especificacion || u.ubicacion) && <span className="block text-xs text-muted md:hidden">{[u.especificacion, u.ubicacion].filter(Boolean).join(' · ')}</span>}
        </span>
      </span>
      <span className="hidden text-xs break-words text-ink-700 md:block">{u.especificacion ?? '—'}</span>
      <span className="hidden text-xs md:block">{u.ubicacion ?? '—'}</span>

      {/* cantidad: se escribe una vez; luego queda fija (se cambia con «Editar» o con el conteo) */}
      <span className="flex items-center gap-1.5 md:justify-end">
        {u.contado_at ? (
          <span className="text-right leading-tight">
            <span className="text-[15px] font-bold tabular"><span className="text-xs font-normal text-muted md:hidden">Cantidad </span>{fmtInt(u.stock)}</span>
            <span className="block text-[11px] text-muted tabular" title="Último conteo">{fmtDate(u.contado_at)}</span>
          </span>
        ) : <>
          <input type="number" inputMode="numeric" min="0" step="1" value={cant} onChange={(e) => setCant(e.target.value)}
                 onKeyDown={(e) => { if (e.key === 'Enter' && cant.trim() !== '') guardarCantidad() }} placeholder="Cantidad"
                 aria-label={`Cantidad de ${u.nombre}`} className="field h-8 w-24 text-right" />
          {/* «Guardar» aparece solo cuando se escribió algo (igual que el precio) */}
          {cant.trim() !== '' && (
            <button type="button" disabled={guardandoCant} onClick={guardarCantidad} className={btnClass('outline', 'sm')}>
              {guardandoCant ? <LoaderCircle className="size-3.5 animate-spin" /> : 'Guardar'}
            </button>
          )}
        </>}
      </span>

      {/* precio: lo pone Logística; el jefe del área solo lo ve */}
      <span className="flex items-center justify-end gap-1.5">
        {precioEditable ? <>
          <input type="number" inputMode="decimal" step="0.01" min="0" value={precio} onChange={(e) => setPrecio(e.target.value)}
                 onKeyDown={(e) => { if (e.key === 'Enter' && precioCambio) guardarPrecio() }} placeholder="S/"
                 aria-label={`Precio de ${u.nombre}`} className="field h-8 w-20 text-right" />
          {precioCambio && (
            <button type="button" disabled={guardandoPrecio} onClick={guardarPrecio} className={btnClass('outline', 'sm')}>
              {guardandoPrecio ? <LoaderCircle className="size-3.5 animate-spin" /> : 'Guardar'}
            </button>
          )}
        </> : <span className="text-sm tabular">{u.costo !== null ? fmtSoles(u.costo) : '—'}</span>}
      </span>

      <span className="col-span-2 flex items-center justify-end gap-1 md:col-span-1">
        <Link href={`/utensilios/${u.id}`} className="px-2 py-1.5 text-xs font-semibold text-brand-600">Editar</Link>
        <button type="button" onClick={() => pedirBaja(u)} title={`Dar de baja ${u.nombre}`} className={`${btnClass('ghost', 'sm')} text-brand-600`}>
          <Trash2 className="size-4" /><span className="sr-only">Dar de baja {u.nombre}</span>
        </button>
      </span>
    </li>
  )
})
