'use client'

import { useState } from 'react'
import { Plus, UserCheck, Users, X } from 'lucide-react'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { Combobox } from '@/components/combobox'
import { btnClass } from '@/components/ui'
import { fmtSoles } from '@/lib/format'
import { cn } from '@/lib/utils'
import { registrarRotura } from '../actions'
import { SubirFoto } from '../foto'

type Ut = { id: string; nombre: string; stock: number; costo: number | null }

/** Rotura: qué se rompió, cuántos, cuándo y quién paga (el que reconoce, o todos los involucrados en partes iguales). */
export function FormRotura({ utensilios, colaboradores, hoy, minimo }: { utensilios: Ut[]; colaboradores: string[]; hoy: string; minimo: string }) {
  // tras registrar, el formulario vuelve a quedar en blanco (también lo elegido con botones)
  const [version, setVersion] = useState(0)
  return (
    <ActionForm action={registrarRotura} onSuccess={() => setVersion((v) => v + 1)} className="card max-w-3xl p-5">
      <Campos key={version} utensilios={utensilios} colaboradores={colaboradores} hoy={hoy} minimo={minimo} />
    </ActionForm>
  )
}

function Campos({ utensilios, colaboradores, hoy, minimo }: { utensilios: Ut[]; colaboradores: string[]; hoy: string; minimo: string }) {
  const [utensilio, setUtensilio] = useState('')
  const [cantidad, setCantidad] = useState('')
  const [reconoce, setReconoce] = useState<'' | 'si' | 'no'>('')
  const [responsable, setResponsable] = useState('')
  const [lista, setLista] = useState(colaboradores)
  const [marcados, setMarcados] = useState<string[]>([])
  const [nuevo, setNuevo] = useState('')

  const u = utensilios.find((x) => x.id === utensilio)
  const total = u?.costo != null && Number(cantidad) > 0 ? u.costo * Number(cantidad) : null
  const pagan = reconoce === 'si' ? (responsable.trim() ? 1 : 0) : marcados.length

  function agregar() {
    const n = nuevo.trim().toUpperCase().replace(/\s+/g, ' ')
    if (!n) return
    if (!lista.includes(n)) setLista([...lista, n].sort())
    if (!marcados.includes(n)) setMarcados([...marcados, n])
    setNuevo('')
  }
  const alternar = (n: string) => setMarcados(marcados.includes(n) ? marcados.filter((x) => x !== n) : [...marcados, n])

  return (
    <div className="grid gap-5">
      <div className="grid gap-4 md:grid-cols-[1fr_9rem_10rem]">
        <label className="block">
          <span className="label">Utensilio *</span>
          <Combobox name="utensilio" required value={utensilio} onChange={setUtensilio} placeholder="Elija el utensilio"
            options={utensilios.map((x) => ({ id: x.id, nombre: `${x.nombre} — hay ${x.stock}` }))} />
        </label>
        <label className="block">
          <span className="label">Cantidad rota *</span>
          <input name="cantidad" type="number" inputMode="numeric" min="1" step="1" max={u?.stock} required value={cantidad}
                 onChange={(e) => setCantidad(e.target.value)} className="field text-right text-base font-semibold" />
        </label>
        <label className="block">
          <span className="label">Fecha *</span>
          <input name="fecha" type="date" required defaultValue={hoy} min={minimo} max={hoy} className="field" />
        </label>
      </div>

      <fieldset>
        <legend className="label">¿Alguien reconoce la rotura? *</legend>
        <input type="hidden" name="reconoce" value={reconoce} />
        <div className="grid gap-2 sm:grid-cols-2">
          {([['si', UserCheck, 'Sí, alguien la reconoce', 'Paga solo esa persona'],
             ['no', Users, 'No, nadie la reconoce', 'Se divide entre los involucrados']] as const).map(([v, Icono, titulo, ayuda]) => (
            <button key={v} type="button" onClick={() => setReconoce(v)}
                    className={cn('flex items-start gap-3 rounded-xl border p-3 text-left transition-colors',
                      reconoce === v ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-line bg-white hover:border-brand-300')}>
              <Icono className={cn('mt-0.5 size-5 shrink-0', reconoce === v ? 'text-brand-700' : 'text-muted')} />
              <span><span className="block font-semibold text-ink-900">{titulo}</span><span className="block text-xs text-muted">{ayuda}</span></span>
            </button>
          ))}
        </div>
      </fieldset>

      {reconoce === 'si' && (
        <label className="block max-w-md">
          <span className="label">¿Quién la reconoce? *</span>
          <Combobox libre name="responsable" required value={responsable} onChange={setResponsable}
            placeholder="Elija o escriba el nombre" options={lista.map((n) => ({ id: n, nombre: n }))} />
        </label>
      )}

      {reconoce === 'no' && (
        <div>
          <span className="label">Involucrados * <span className="font-normal text-muted">(toque para marcar)</span></span>
          {marcados.map((n) => <input key={n} type="hidden" name="involucrado" value={n} />)}
          <div className="flex flex-wrap gap-2">
            {lista.map((n) => (
              <button key={n} type="button" onClick={() => alternar(n)}
                      className={cn('rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors',
                        marcados.includes(n) ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink-700 hover:border-brand-300')}>
                {n}{marcados.includes(n) && <X className="ml-1 inline size-3.5" />}
              </button>
            ))}
          </div>
          <div className="mt-2 flex max-w-md gap-2">
            <input value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder="Agregar otro nombre"
                   onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar() } }} className="field" aria-label="Nombre del involucrado" />
            <button type="button" onClick={agregar} className={btnClass('outline')}><Plus className="size-4" /> Agregar</button>
          </div>
        </div>
      )}

      {reconoce && total !== null && pagan > 0 && (
        <p className="rounded-xl bg-sand px-4 py-3 text-sm text-ink-700">
          Total {fmtSoles(total)}{pagan > 1 ? <> entre {pagan} personas: <b>{fmtSoles(Math.round((total / pagan) * 100) / 100)} cada uno</b></> : <> a cargo de <b>{reconoce === 'si' ? responsable.toUpperCase() : marcados[0]}</b></>}.
        </p>
      )}
      {reconoce && u && u.costo == null && (
        <p className="text-sm text-muted">Este utensilio aún no tiene costo: Logística lo fija y el descuento se calcula solo.</p>
      )}

      <label className="block">
        <span className="label">Observación</span>
        <textarea name="observacion" rows={2} placeholder="Cómo ocurrió (opcional)" className="field" />
      </label>
      <SubirFoto carpeta="roturas" />

      <div className="flex justify-end border-t border-line pt-4">
        <SubmitButton listo={() => !!utensilio && Number(cantidad) > 0 && pagan > 0}>Registrar rotura</SubmitButton>
      </div>
    </div>
  )
}
