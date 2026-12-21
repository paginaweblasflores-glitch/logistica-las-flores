'use client'

import { memo, useCallback, useState, useTransition } from 'react'
import Link from 'next/link'
import { LoaderCircle, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ProductoFoto } from '@/components/producto-foto'
import { btnClass } from '@/components/ui'
import { fmtDate, fmtInt, fmtSoles } from '@/lib/format'
import { darDeBajaEnLista, guardarCantidadEnLista, guardarPrecioEnLista } from './actions'

export type UtensilioLista = { id: string; nombre: string; especificacion: string | null; marca: string | null; ubicacion: string | null
  foto: string | null; costo: number | null; stock: number; contado_at: string | null }

const COLUMNAS = 'md:grid-cols-[minmax(0,1fr)_8rem_10rem_6.5rem_9rem_5.5rem]'

/**
 * Lista de utensilios del área. Una sola lista para computadora y celular (antes se dibujaba dos veces), y cada
 * guardado responde al instante: solo cambia la fila, sin volver a cargar la página.
 */
export function ListaUtensilios({ lista, precioEditable }: { lista: UtensilioLista[]; precioEditable: boolean }) {
  const [quitados, setQuitados] = useState<Set<string>>(new Set())
  const [baja, setBaja] = useState<UtensilioLista | null>(null)
  const [quitando, empezar] = useTransition()
  const pedirBaja = useCallback((u: UtensilioLista) => setBaja(u), [])

  function confirmarBaja() {
    const u = baja
    if (!u) return
    empezar(async () => {
      const r = await darDeBajaEnLista(u.id)
      if (r?.error) { toast.error(r.error); return }
      setQuitados((x) => new Set(x).add(u.id))
      setBaja(null)
      toast.success(`${u.nombre} dado de baja.`)
    })
  }

  return (
    <>
      <div className={`hidden gap-3 border-b border-line bg-sand px-4 py-2 text-xs font-semibold text-muted md:grid ${COLUMNAS}`}>
        <span>Utensilio</span><span>Ubicación</span><span className="text-right">Cantidad</span><span>Último conteo</span>
        <span className="text-right">Precio</span><span />
      </div>
      <ul className="divide-y divide-line">
        {lista.filter((u) => !quitados.has(u.id)).map((u) => (
          // la clave lleva los datos: si cambian en el servidor (p. ej. desde «Editar»), la fila toma los nuevos
          <Fila key={`${u.id}|${u.stock}|${u.contado_at}|${u.costo}|${u.nombre}|${u.especificacion}|${u.marca}|${u.ubicacion}|${u.foto}`} inicial={u} precioEditable={precioEditable} pedirBaja={pedirBaja} />
        ))}
      </ul>

      {baja && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => !quitando && setBaja(null)}>
          <div role="dialog" aria-modal="true" className="card w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
            <p className="font-semibold text-ink-900">¿Dar de baja «{baja.nombre}»?</p>
            <p className="mt-1 text-sm text-muted">Deja de salir en la lista y el conteo. Sus roturas ya registradas se conservan.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" disabled={quitando} onClick={() => setBaja(null)} className={btnClass('ghost')}>Cancelar</button>
              <button type="button" disabled={quitando} onClick={confirmarBaja} className={btnClass('primary')}>
                {quitando && <LoaderCircle className="size-4 animate-spin" />} Dar de baja
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/** Una fila. Memo: al guardar en otra fila, esta no se vuelve a dibujar. */
const Fila = memo(function Fila({ inicial, precioEditable, pedirBaja }: {
  inicial: UtensilioLista; precioEditable: boolean; pedirBaja: (u: UtensilioLista) => void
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
    <li className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 ${COLUMNAS}`}>
      <span className="col-span-2 flex min-w-0 items-center gap-3 md:col-span-1">
        <ProductoFoto src={u.foto} alt={u.nombre} size="md" />
        <span className="min-w-0">
          <span className="block font-semibold text-ink-900">{u.nombre}</span>
          {(u.especificacion || u.marca) && <span className="block text-xs text-muted">{[u.especificacion, u.marca].filter(Boolean).join(' · ')}</span>}
          {u.ubicacion && <span className="block text-xs text-muted md:hidden">{u.ubicacion}</span>}
        </span>
      </span>
      <span className="hidden text-xs md:block">{u.ubicacion ?? '—'}</span>

      {/* cantidad: se escribe una vez; luego queda fija (se cambia con «Editar» o con el conteo) */}
      <span className="flex items-center gap-2 md:justify-end">
        {u.contado_at ? (
          <span className="text-[15px] font-bold tabular"><span className="text-xs font-normal text-muted md:hidden">Cantidad </span>{fmtInt(u.stock)}</span>
        ) : <>
          <input type="number" inputMode="numeric" min="0" step="1" value={cant} onChange={(e) => setCant(e.target.value)}
                 onKeyDown={(e) => { if (e.key === 'Enter') guardarCantidad() }} placeholder="Cantidad"
                 aria-label={`Cantidad de ${u.nombre}`} className="field h-9 w-24 text-right" />
          <button type="button" disabled={guardandoCant || cant.trim() === ''} onClick={guardarCantidad} className={btnClass('primary', 'sm')}>
            {guardandoCant ? <LoaderCircle className="size-3.5 animate-spin" /> : 'Guardar'}
          </button>
        </>}
      </span>
      <span className="hidden text-xs text-muted md:block">{u.contado_at ? fmtDate(u.contado_at) : ''}</span>

      {/* precio: lo pone Logística; el jefe del área solo lo ve */}
      <span className="flex items-center justify-end gap-1.5">
        {precioEditable ? <>
          <input type="number" inputMode="decimal" step="0.01" min="0" value={precio} onChange={(e) => setPrecio(e.target.value)}
                 onKeyDown={(e) => { if (e.key === 'Enter' && precioCambio) guardarPrecio() }} placeholder="S/"
                 aria-label={`Precio de ${u.nombre}`} className="field h-8 w-24 text-right" />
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
