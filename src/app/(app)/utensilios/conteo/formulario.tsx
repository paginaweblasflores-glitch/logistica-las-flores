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
/** cantidad null: todo lo que queda por explicar */
export type Parte = { cantidad: string | null; motivo: '' | 'rotura' | 'otro'; explicacion: string; responsables: string[] }
export type Fila = { contado: string; partes: Parte[] }

/** sin tildes ni mayúsculas, para buscar */
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const VACIA: Fila = { contado: '', partes: [] }
const PARTE: Parte = { cantidad: null, motivo: '', explicacion: '', responsables: [] }

/** Faltante (lo que no apareció) de una fila: solo si ya tenía cantidad y se contó menos. */
const faltante = (u: U, f: Fila) => (u.contado_at && f.contado.trim() !== '' ? Math.max(u.stock - Number(f.contado), 0) : 0)
/** Reparte lo que falta entre las partes escritas; si aún queda algo, abre sola otra parte para eso. */
function repartir(falta: number, partes: Parte[]) {
  const lineas: (Parte & { n: number })[] = []
  let queda = falta
  for (const p of [...partes, PARTE]) {
    if (!queda) break
    const n = p.cantidad === null ? queda : Math.min(Math.max(Math.trunc(Number(p.cantidad) || 0), 0), queda)
    lineas.push({ ...p, n })
    queda -= n
  }
  return lineas
}
const parteLista = (p: Parte & { n: number }) => p.n > 0 && (p.motivo === 'rotura' ? p.responsables.length > 0 : p.motivo === 'otro' && p.explicacion.trim() !== '')
const explicada = (u: U, f: Fila) => repartir(faltante(u, f), f.partes).every(parteLista)

/**
 * Conteo del área: precio, stock, lo contado y la diferencia. Si falta algo, se explica: «Rotura» (con el o los
 * responsables: el descuento sale solo) u «Otro motivo» (se escribe). Si faltan varios, se reparten por cantidad:
 * 1 roto y 1 retirado. Lo que se deja en blanco no cambia.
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
    return { id: u.id, contado: Number(f.contado), partes: repartir(faltante(u, f), f.partes).filter((p) => p.n > 0).map((p) => ({ cantidad: p.n, motivo: p.motivo || null, explicacion: p.explicacion, responsables: p.responsables })) }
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
  const lineas = repartir(falta, f.partes)
  const cambiarParte = (i: number, cambio: Partial<Parte>) =>
    cambiar(u.id, { partes: Array.from({ length: Math.max(f.partes.length, i + 1) }, (_, k) => ({ ...(f.partes[k] ?? PARTE), ...(k === i ? cambio : {}) })) })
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
          <p className="text-sm font-semibold text-brand-700">{falta === 1 ? 'Falta 1' : `Faltan ${falta}`}</p>
          {lineas.map((p, i) => (
            <ParteDelFaltante key={i} p={p} repartible={falta > 1 && (lineas.length > 1 || p.motivo !== '')} nombre={u.nombre} costo={u.costo} opciones={opciones} cambiar={(c) => cambiarParte(i, c)} />
          ))}
        </div>
      )}
    </li>
  )
})

/** Cuántos de los que faltan, por qué motivo y, si es rotura, quién responde. */
function ParteDelFaltante({ p, repartible, nombre, costo, opciones, cambiar }: {
  p: Parte & { n: number }; repartible: boolean; nombre: string; costo: number | null; opciones: Opcion[]; cambiar: (cambio: Partial<Parte>) => void
}) {
  const total = costo !== null ? p.n * costo : null
  return (
    <div className="mt-2 border-t border-brand-200 pt-2 first-of-type:border-0 first-of-type:pt-0">
      <div className="flex flex-wrap items-center gap-2">
        {repartible && (
          <input type="number" inputMode="numeric" min="1" step="1" value={p.cantidad === '' ? '' : p.n} onFocus={(e) => e.target.select()}
                 onChange={(e) => cambiar({ cantidad: e.target.value })} aria-label={`Cuántos ${nombre} con este motivo`} className="field h-10 w-18 text-right text-base font-semibold" />
        )}
        {([['rotura', 'Rotura'], ['otro', 'Otro motivo']] as const).map(([v, t]) => (
          <button key={v} type="button" onClick={() => cambiar({ motivo: v })}
                  className={cn('rounded-full border px-3 py-1.5 text-sm font-semibold',
                    p.motivo === v ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink-700')}>
            {t}
          </button>
        ))}
      </div>
      {p.motivo === 'rotura' && (
        <div className="mt-3">
          <div className="max-w-md">
            <Combobox key={p.responsables.length} value="" placeholder="Busque al responsable (uno o varios)"
              onChange={(n) => n && !p.responsables.includes(n) && cambiar({ responsables: [...p.responsables, n] })}
              options={opciones.filter((o) => !p.responsables.includes(o.id))} ariaLabel={`Responsables de ${nombre}`} />
          </div>
          {p.responsables.length > 0 && (
            <>
              <div className="mt-2 flex flex-wrap gap-2">
                {p.responsables.map((n) => (
                  <button key={n} type="button" title="Quitar" onClick={() => cambiar({ responsables: p.responsables.filter((x) => x !== n) })}
                          className="rounded-full border border-brand-600 bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white">
                    {n}<X className="ml-1 inline size-3.5" />
                  </button>
                ))}
              </div>
              <p className="mt-2 text-sm text-ink-700">
                {total === null ? 'Sin precio: el descuento se calcula cuando Logística lo ponga.'
                  : p.responsables.length > 1
                    ? <>Descuento {fmtSoles(total)} entre {p.responsables.length}: <b>{fmtSoles(Math.round((total / p.responsables.length) * 100) / 100)} cada uno</b></>
                    : <>Descuento: <b>{fmtSoles(total)}</b></>}
              </p>
            </>
          )}
        </div>
      )}
      {p.motivo === 'otro' && (
        <input value={p.explicacion} onChange={(e) => cambiar({ explicacion: e.target.value })} placeholder="Escriba el motivo"
               aria-label={`Motivo del faltante de ${nombre}`} className="field mt-3 max-w-md" />
      )}
    </div>
  )
}
