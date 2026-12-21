'use client'

import { memo, useCallback, useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { ProductoFoto } from '@/components/producto-foto'
import { Combobox } from '@/components/combobox'
import { Badge } from '@/components/ui'
import { fmtSoles } from '@/lib/format'
import { cn } from '@/lib/utils'
import { guardarConteo } from '../actions'

type U = { id: string; nombre: string; especificacion: string | null; marca: string | null; ubicacion: string | null
  foto: string | null; stock: number; contado_at: string | null; costo: number | null }
export type Fila = { contado: string; motivo: '' | 'rotura' | 'otro'; explicacion: string; responsables: string[] }

/** sin tildes ni mayúsculas, para buscar */
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const VACIA: Fila = { contado: '', motivo: '', explicacion: '', responsables: [] }

/** Faltante (lo que no apareció) de una fila: solo si ya tenía cantidad y se contó menos. */
const faltante = (u: U, f: Fila) => (u.contado_at && f.contado.trim() !== '' ? Math.max(u.stock - Number(f.contado), 0) : 0)
const explicada = (u: U, f: Fila) => {
  if (!faltante(u, f)) return true
  if (f.motivo === 'rotura') return f.responsables.length > 0
  if (f.motivo === 'otro') return f.explicacion.trim() !== ''
  return false
}

/**
 * Conteo del área: precio, stock, lo contado y la diferencia. Si falta algo, se explica: «Rotura» (con el o los
 * responsables: el descuento sale solo) u «Otro motivo» (se escribe). Lo que se deja en blanco no cambia.
 */
export function FormConteo({ area, lista, personal, guardado, observacion }: {
  area: string; lista: U[]; personal: string[]; guardado: Record<string, Fila>; observacion: string
}) {
  const [buscar, setBuscar] = useState('')
  // lo ya guardado del conteo en curso (avance de días anteriores)
  const [filas, setFilas] = useState<Record<string, Fila>>(guardado)
  const b = norm(buscar.trim())
  const fila = (id: string) => filas[id] ?? VACIA
  // estable: así solo se vuelve a dibujar la fila que cambió (no las 181)
  const cambiar = useCallback((id: string, cambio: Partial<Fila>) => setFilas((x) => ({ ...x, [id]: { ...(x[id] ?? VACIA), ...cambio } })), [])
  const opciones = useMemo(() => personal.map((n) => ({ id: n, nombre: n })), [personal])

  const escritos = lista.filter((u) => fila(u.id).contado.trim() !== '')
  const pendientes = escritos.filter((u) => !explicada(u, fila(u.id))).length
  const items = escritos.map((u) => {
    const f = fila(u.id)
    return { id: u.id, contado: Number(f.contado), ...(faltante(u, f) ? { motivo: f.motivo, explicacion: f.explicacion, responsables: f.responsables } : {}) }
  })

  return (
    <ActionForm action={guardarConteo} className="card">
      <input type="hidden" name="area" value={area} />
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <label className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" />
          <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar utensilio…" className="field pl-9" aria-label="Buscar utensilio" />
        </label>
        <span className="text-sm text-muted">{escritos.length} de {lista.length} contados</span>
      </div>
      {/* encabezado (computadora) */}
      <div className="hidden grid-cols-[minmax(0,1fr)_6rem_5rem_7rem_6rem] gap-3 border-b border-line bg-sand px-4 py-2 text-xs font-semibold text-muted md:grid">
        <span>Utensilio</span><span className="text-right">Precio</span><span className="text-right">Stock</span>
        <span className="text-right">Contado</span><span className="text-right">Diferencia</span>
      </div>
      <ul className="divide-y divide-line">
        {lista.map((u) => (
          <FilaConteo key={u.id} u={u} f={fila(u.id)} cambiar={cambiar} opciones={opciones}
            oculto={!!b && !norm(`${u.nombre} ${u.especificacion ?? ''} ${u.marca ?? ''}`).includes(b)} />
        ))}
      </ul>
      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-line bg-white px-4 py-3">
        <input name="observacion" defaultValue={observacion} placeholder="Observación (opcional)" className="field min-w-56 flex-1" />
        {pendientes > 0 && <span className="text-sm font-semibold text-brand-700">{pendientes} faltante(s) sin motivo</span>}
        <SubmitButton name="accion" value="avance" variant="outline">Guardar avance</SubmitButton>
        <SubmitButton name="accion" value="terminar" listo={() => escritos.length > 0 && pendientes === 0}
          confirm={`¿Dar el conteo por terminado? Las cantidades contadas (${escritos.length} de ${lista.length}) pasan a ser el stock real, se registran las roturas y queda en el historial. Lo no contado no cambia.`}>
          Conteo terminado
        </SubmitButton>
      </div>
    </ActionForm>
  )
}

type Opcion = { id: string; nombre: string }
/** Una fila del conteo. Memo: al escribir en otra fila, esta no se vuelve a dibujar. */
const FilaConteo = memo(function FilaConteo({ u, f, oculto, cambiar, opciones }: {
  u: U; f: Fila; oculto: boolean; cambiar: (id: string, cambio: Partial<Fila>) => void; opciones: Opcion[]
}) {
  const dif = u.contado_at && f.contado.trim() !== '' ? Number(f.contado) - u.stock : 0
  const falta = faltante(u, f)
  const total = u.costo != null ? falta * u.costo : null
  return (
    // los ocultos por la búsqueda siguen en la lista: no se pierde lo ya escrito
    <li className={cn('px-4 py-3', oculto && 'hidden')}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 md:grid-cols-[minmax(0,1fr)_6rem_5rem_7rem_6rem]">
        <span className="col-span-2 flex min-w-0 items-center gap-3 md:col-span-1">
          <ProductoFoto src={u.foto} alt={u.nombre} size="md" />
          <span className="min-w-0">
            <span className="block font-semibold text-ink-900">{u.nombre}</span>
            <span className="block text-xs text-muted">{[u.especificacion, u.marca, u.ubicacion].filter(Boolean).join(' · ')}</span>
          </span>
        </span>
        {/* celular: precio y stock en una línea; computadora: en sus columnas */}
        <span className="text-sm text-muted md:hidden">
          {u.costo != null ? fmtSoles(u.costo) : 'Sin precio'} · {u.contado_at ? <>Stock <b className="text-ink-900">{u.stock}</b></> : <Badge tone="amber">Sin cantidad</Badge>}
        </span>
        <span className="hidden text-right text-sm tabular md:block">{u.costo != null ? fmtSoles(u.costo) : '—'}</span>
        <span className="hidden text-right text-sm font-semibold tabular md:block">{u.contado_at ? u.stock : <Badge tone="amber">Sin cantidad</Badge>}</span>
        <span className="flex items-center justify-end gap-3 md:contents">
          <input type="number" inputMode="numeric" min="0" step="1" value={f.contado}
                 onChange={(e) => cambiar(u.id, { contado: e.target.value })}
                 aria-label={`Cantidad contada de ${u.nombre}`} className="field h-11 w-24 justify-self-end text-right text-base font-semibold" />
          <span className={cn('w-12 text-right text-base font-bold tabular md:w-auto', dif < 0 ? 'text-brand-600' : 'text-leaf-600')}>
            {dif ? (dif > 0 ? `+${dif}` : dif) : ''}
          </span>
        </span>
      </div>

      {falta > 0 && (
        <div className="mt-3 rounded-xl border border-brand-200 bg-brand-50/50 p-3 md:ml-15">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-brand-700">Faltan {falta}:</span>
            {([['rotura', 'Rotura'], ['otro', 'Otro motivo']] as const).map(([v, t]) => (
              <button key={v} type="button" onClick={() => cambiar(u.id, { motivo: v })}
                      className={cn('rounded-full border px-3 py-1.5 text-sm font-semibold',
                        f.motivo === v ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink-700')}>
                {t}
              </button>
            ))}
          </div>
          {f.motivo === 'rotura' && (
            <div className="mt-3">
              <div className="max-w-md">
                <Combobox key={f.responsables.length} value="" placeholder="Busque al responsable (uno o varios)"
                  onChange={(n) => n && !f.responsables.includes(n) && cambiar(u.id, { responsables: [...f.responsables, n] })}
                  options={opciones.filter((o) => !f.responsables.includes(o.id))} ariaLabel={`Responsables de ${u.nombre}`} />
              </div>
              {f.responsables.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {f.responsables.map((n) => (
                    <button key={n} type="button" title="Quitar" onClick={() => cambiar(u.id, { responsables: f.responsables.filter((x) => x !== n) })}
                            className="rounded-full border border-brand-600 bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white">
                      {n}<X className="ml-1 inline size-3.5" />
                    </button>
                  ))}
                </div>
              )}
              {f.responsables.length > 0 && (
                <p className="mt-2 text-sm text-ink-700">
                  {total === null ? 'Sin precio: el descuento se calcula cuando Logística lo ponga.'
                    : f.responsables.length > 1
                      ? <>Descuento {fmtSoles(total)} entre {f.responsables.length}: <b>{fmtSoles(Math.round((total / f.responsables.length) * 100) / 100)} cada uno</b></>
                      : <>Descuento: <b>{fmtSoles(total)}</b></>}
                </p>
              )}
            </div>
          )}
          {f.motivo === 'otro' && (
            <input value={f.explicacion} onChange={(e) => cambiar(u.id, { explicacion: e.target.value })} placeholder="Escriba el motivo"
                   aria-label={`Motivo del faltante de ${u.nombre}`} className="field mt-3 max-w-md" />
          )}
        </div>
      )}
    </li>
  )
})
