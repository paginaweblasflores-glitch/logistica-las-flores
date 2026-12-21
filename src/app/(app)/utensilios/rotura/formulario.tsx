'use client'

import { useState } from 'react'
import { UserCheck, Users, X } from 'lucide-react'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { Combobox } from '@/components/combobox'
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
  const [marcados, setMarcados] = useState<string[]>([])
  const opciones = colaboradores.map((n) => ({ id: n, nombre: n }))

  const u = utensilios.find((x) => x.id === utensilio)
  const total = u?.costo != null && Number(cantidad) > 0 ? u.costo * Number(cantidad) : null
  const pagan = reconoce === 'si' ? (responsable.trim() ? 1 : 0) : marcados.length

  const sumar = (n: string) => { if (n && !marcados.includes(n)) setMarcados([...marcados, n]) }
  const quitar = (n: string) => setMarcados(marcados.filter((x) => x !== n))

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
          <Combobox name="responsable" required value={responsable} onChange={setResponsable}
            placeholder="Busque el nombre" options={opciones} />
        </label>
      )}

      {reconoce === 'no' && (
        <div>
          <span className="label">Involucrados * <span className="font-normal text-muted">(uno o varios)</span></span>
          {marcados.map((n) => <input key={n} type="hidden" name="involucrado" value={n} />)}
          <div className="max-w-md">
            {/* cada nombre elegido se suma a la lista de abajo y el buscador queda libre para el siguiente */}
            <Combobox key={marcados.length} value="" onChange={sumar} placeholder="Busque el nombre"
              options={opciones.filter((o) => !marcados.includes(o.id))} ariaLabel="Buscar involucrado" />
          </div>
          {marcados.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {marcados.map((n) => (
                <button key={n} type="button" onClick={() => quitar(n)} title="Quitar"
                        className="rounded-full border border-brand-600 bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white">
                  {n}<X className="ml-1 inline size-3.5" />
                </button>
              ))}
            </div>
          )}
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
