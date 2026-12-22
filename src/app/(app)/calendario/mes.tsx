'use client'

import { useState } from 'react'
import { Bell, Pencil, Plus, Trash2, X } from 'lucide-react'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { ComboInput } from '@/components/combo-input'
import { Section, btnClass } from '@/components/ui'
import { cn } from '@/lib/utils'
import { casillasDelMes, colorDe, DIAS_AVISO, TIPO_INICIAL, type Actividad, type TipoActividad } from '@/lib/calendario'
import { eliminarActividad, guardarActividad } from './actions'

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const largo = (dia: string) => {
  const t = new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}
const aviso = (n: number) => (n === 0 ? 'Avisa el mismo día' : `Avisa ${n} ${n === 1 ? 'día' : 'días'} antes`)

/** El mes con sus actividades por color; al elegir un día, al lado se ve lo que toca y se agrega, modifica o elimina. */
export function CalendarioMes({ mes, hoy, inicial, tipos, actividades }: { mes: string; hoy: string; inicial: string; tipos: TipoActividad[]; actividades: Actividad[] }) {
  const [dia, setDia] = useState(inicial)
  const delDia = actividades.filter((a) => a.fecha === dia)
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="card overflow-hidden">
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-b border-line px-4 py-3 text-xs text-ink-700">
          {tipos.map((t) => (
            <li key={t.nombre} className="flex items-center gap-1.5"><span className={cn('size-2.5 rounded-full', colorDe(t.color).punto)} />{t.nombre}</li>
          ))}
          <li className="flex items-center gap-1.5"><span className="size-3 rounded border border-line-strong bg-[#ddd6cc]" />Día pasado</li>
        </ul>
        <div className="grid grid-cols-7 bg-th text-center text-xs font-semibold text-ink-700">
          {DIAS.map((d) => <span key={d} className="py-2">{d}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-px border-t border-line bg-line">
          {casillasDelMes(mes).map((d, i) => {
            if (!d) return <span key={i} className="bg-canvas/60" />
            const suyas = actividades.filter((a) => a.fecha === d)
            const pasado = d < hoy
            return (
              <button key={d} type="button" onClick={() => setDia(d)} aria-pressed={d === dia} aria-current={d === hoy ? 'date' : undefined}
                aria-label={`${largo(d)}${suyas.length ? `: ${suyas.map((a) => a.titulo).join(', ')}` : ', sin actividades'}`}
                className={cn('flex min-h-16 min-w-0 flex-col items-stretch gap-1 p-1.5 text-left transition-colors focus-visible:z-10 sm:min-h-24',
                  pasado ? 'bg-[#ddd6cc] hover:bg-[#d3cbc0]' : 'bg-white hover:bg-sand', d === dia && 'ring-2 ring-ink-900 ring-inset')}>
                <span className={cn('grid size-6 place-items-center rounded-full text-[13px] font-semibold tabular',
                  d === hoy ? 'bg-brand-600 text-white' : pasado ? 'text-ink-600' : 'text-ink-900')}>{Number(d.slice(8))}</span>
                <span className="flex flex-wrap gap-1 sm:flex-col">
                  {suyas.map((a) => (
                    <span key={a.id} className={cn('rounded sm:px-1.5 sm:py-0.5', colorDe(a.tipo.color).marca, pasado && 'opacity-70')}>
                      <span className={cn('block size-2.5 rounded-full sm:hidden', colorDe(a.tipo.color).punto)} />
                      <span className="hidden text-[11px] leading-tight font-semibold break-words sm:line-clamp-3">{a.titulo}</span>
                    </span>
                  ))}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <Dia key={dia} dia={dia} lista={delDia} tipos={tipos} />
    </div>
  )
}

/** Lo que toca en el día elegido */
function Dia({ dia, lista, tipos }: { dia: string; lista: Actividad[]; tipos: TipoActividad[] }) {
  /** la actividad que se modifica, «nueva» o ninguna */
  const [abierto, setAbierto] = useState<string | null>(null)
  const cerrar = () => setAbierto(null)
  return (
    <Section title={largo(dia)} bodyClassName="p-0"
      actions={abierto !== 'nueva' && <button type="button" onClick={() => setAbierto('nueva')} className={btnClass('primary', 'sm')}><Plus className="size-4" /> Agregar</button>}>
      {abierto === 'nueva' && <div className="border-b border-line p-4"><Formulario dia={dia} tipos={tipos} cerrar={cerrar} /></div>}
      {lista.length ? (
        <ul className="divide-y divide-line">
          {lista.map((a) => (
            <li key={a.id} className="p-4">
              {abierto === a.id ? <Formulario dia={dia} tipos={tipos} actividad={a} cerrar={cerrar} /> : (
                <div className="flex items-start gap-2.5">
                  <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', colorDe(a.tipo.color).punto)} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold break-words text-ink-900">{a.titulo}</p>
                    {a.detalle && <p className="mt-0.5 text-sm break-words whitespace-pre-line text-ink-700">{a.detalle}</p>}
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted"><Bell className="size-3.5" />{aviso(a.dias_aviso)}</p>
                  </div>
                  <button type="button" onClick={() => setAbierto(a.id)} className={btnClass('ghost', 'sm')} title="Modificar">
                    <Pencil className="size-4" /><span className="sr-only">Modificar {a.titulo}</span>
                  </button>
                  <ActionForm action={eliminarActividad}>
                    <input type="hidden" name="id" value={a.id} />
                    <SubmitButton size="sm" variant="ghost" className="text-brand-600" confirm={`¿Eliminar «${a.titulo}» de este día?`}>
                      <Trash2 className="size-4" /><span className="sr-only">Eliminar {a.titulo}</span>
                    </SubmitButton>
                  </ActionForm>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : abierto !== 'nueva' && <p className="px-4 py-8 text-center text-sm text-muted">Sin actividades este día</p>}
    </Section>
  )
}

function Formulario({ dia, tipos, actividad: a, cerrar }: { dia: string; tipos: TipoActividad[]; actividad?: Actividad; cerrar: () => void }) {
  return (
    <ActionForm action={guardarActividad} onSuccess={cerrar} className="space-y-3">
      {a && <input type="hidden" name="id" value={a.id} />}
      <label className="block"><span className="label">Qué hay que hacer</span>
        <input name="titulo" defaultValue={a?.titulo} required autoFocus autoComplete="off" maxLength={120} className="field uppercase" /></label>
      <label className="block"><span className="label">Tipo</span>
        <ComboInput name="tipo" opciones={tipos.map((t) => ({ id: t.nombre, nombre: t.nombre }))} defaultValue={a?.tipo.nombre ?? TIPO_INICIAL} required /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="label">Fecha</span>
          <input type="date" name="fecha" defaultValue={a?.fecha ?? dia} required className="field" /></label>
        <label className="block"><span className="label">Avisar (días antes)</span>
          <input type="number" name="dias_aviso" min="0" max="60" step="1" inputMode="numeric" defaultValue={a?.dias_aviso ?? DIAS_AVISO} required className="field" /></label>
      </div>
      <label className="block"><span className="label">Detalle (opcional)</span>
        <textarea name="detalle" defaultValue={a?.detalle ?? ''} rows={3} className="field h-auto py-2" /></label>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={cerrar} className={btnClass('ghost')} title="Cerrar"><X className="size-4" /> Cerrar</button>
        {a ? <SubmitButton soloConCambios>Guardar cambios</SubmitButton>
          : <SubmitButton listo={(d) => String(d.get('titulo') ?? '').trim() !== '' && !!d.get('fecha') && !!d.get('tipo')}>Agregar</SubmitButton>}
      </div>
    </ActionForm>
  )
}
