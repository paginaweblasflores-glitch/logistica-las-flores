'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Bell, Pencil, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import type { ActionResult } from '@/lib/actions'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { ComboInput } from '@/components/combo-input'
import { SelectorMes } from '@/components/selector-mes'
import { btnClass } from '@/components/ui'
import { cn } from '@/lib/utils'
import { casillasDelMes, colorDe, DIAS_AVISO, moverMes, TIPO_INICIAL, type Actividad, type TipoActividad } from '@/lib/calendario'
import { eliminarActividad, guardarActividad } from './actions'

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const largo = (dia: string) => {
  const t = new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}
const aviso = (n: number) => (n === 0 ? 'Avisa el mismo día' : `Avisa ${n} ${n === 1 ? 'día' : 'días'} antes`)

/** El mes a pantalla completa, con sus actividades por color; al tocar un día se abre su ventana (lo que toca, o agregar si está vacío). */
export function CalendarioMes({ mes, hoy, tipos, actividades }: { mes: string; hoy: string; tipos: TipoActividad[]; actividades: Actividad[] }) {
  // la campanita llega con «?dia=»: ese día se abre solo
  const pedido = useSearchParams().get('dia')
  const delMes = pedido?.startsWith(`${mes}-`) ? pedido : null
  const [dia, setDia] = useState(delMes)
  const [previo, setPrevio] = useState(delMes)
  if (delMes !== previo) { setPrevio(delMes); if (delMes) setDia(delMes) }
  function cerrar() {
    setDia(null)
    // sin «dia» en la dirección: al recargar no se vuelve a abrir, y el mismo aviso de la campanita sí lo abre otra vez
    if (pedido) window.history.replaceState(null, '', `/calendario?mes=${mes}`)
  }
  return (
    <div className="card flex flex-col lg:min-h-[calc(100dvh-3rem)]">
      <h1 className="sr-only">Calendario</h1>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-3">
        <ul className="flex flex-1 basis-80 flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-700">
          {tipos.map((t) => (
            <li key={t.nombre} className="flex items-center gap-1.5"><span className={cn('size-2.5 rounded-full', colorDe(t.color).punto)} />{t.nombre}</li>
          ))}
          <li className="flex items-center gap-1.5"><span className="size-3 rounded border border-line-strong bg-[#ddd6cc]" />Día pasado</li>
        </ul>
        <SelectorMes mes={mes} hoy={hoy} base="/calendario" anterior={moverMes(mes, -1)} siguiente={moverMes(mes, 1)} />
      </div>
      <div className="grid grid-cols-7 bg-th text-center text-xs font-semibold text-ink-700">
        {DIAS.map((d) => <span key={d} className="py-2">{d}</span>)}
      </div>
      <div className="grid flex-1 grid-cols-7 gap-px overflow-hidden rounded-b-2xl border-t border-line bg-line">
        {casillasDelMes(mes).map((d, i) => {
          if (!d) return <span key={i} className="bg-canvas/60" />
          const suyas = actividades.filter((a) => a.fecha === d)
          const pasado = d < hoy
          return (
            <button key={d} type="button" onClick={() => setDia(d)} aria-haspopup="dialog" aria-current={d === hoy ? 'date' : undefined}
              aria-label={`${largo(d)}${suyas.length ? `: ${suyas.map((a) => a.titulo).join(', ')}` : ', sin actividades'}`}
              className={cn('flex min-h-16 min-w-0 flex-col items-stretch gap-1 p-1.5 text-left transition-colors focus-visible:z-10 sm:min-h-20',
                pasado ? 'bg-[#ddd6cc] hover:bg-[#d3cbc0]' : 'bg-white hover:bg-sand')}>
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
      {dia && <Dia key={dia} dia={dia} lista={actividades.filter((a) => a.fecha === dia)} tipos={tipos} alCerrar={cerrar} />}
    </div>
  )
}

/** Ventana del día: sus actividades con «Agregar» abajo; si está vacío, directo el formulario. */
function Dia({ dia, lista, tipos, alCerrar }: { dia: string; lista: Actividad[]; tipos: TipoActividad[]; alCerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const titulo = useId()
  /** la actividad que se modifica, «nueva» o ninguna (la lista) */
  const [abierto, setAbierto] = useState<string | null>(lista.length ? null : 'nueva')
  // el error se muestra en la ventana: la notificación queda detrás de ella
  const [error, setError] = useState('')
  useEffect(() => {
    dialogo.current?.showModal()
    dialogo.current?.querySelector<HTMLInputElement>('input[name="titulo"]')?.focus()   // día vacío: listo para escribir
  }, [])
  const cerrar = () => dialogo.current?.close()
  const ver = (que: string | null) => { setError(''); setAbierto(que) }
  const editada = lista.find((a) => a.id === abierto)

  async function guardar(previo: ActionResult, fd: FormData) {
    const r = await guardarActividad(previo, fd)
    setError(r?.error ?? '')
    return r
  }
  // al eliminar, su fila desaparece antes de poder avisar: el aviso sale de aquí
  async function eliminar(previo: ActionResult, fd: FormData): Promise<ActionResult> {
    const r = await eliminarActividad(previo, fd)
    setError(r?.error ?? '')
    if (r?.error) return r
    toast.success(r?.message)
    if (lista.length <= 1) cerrar()
  }
  return (
    <dialog ref={dialogo} aria-labelledby={titulo} onClose={(e) => { if (e.target === dialogo.current) alCerrar() }} onClick={(e) => { if (e.target === dialogo.current) cerrar() }}
      className="m-auto w-[min(640px,calc(100vw-32px))] rounded-2xl border border-line bg-white p-0 text-left text-ink-900 shadow-2xl backdrop:bg-ink-950/50">
      <header className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
        <div>
          <h2 id={titulo} className="text-lg font-bold">{largo(dia)}</h2>
          {(editada || abierto === 'nueva') && <p className="text-sm text-muted">{editada ? 'Modificar actividad' : 'Agregar actividad'}</p>}
        </div>
        <button type="button" onClick={cerrar} className={cn(btnClass('ghost'), 'w-10 px-0')} aria-label="Cerrar" title="Cerrar"><X className="size-5" /></button>
      </header>
      {error && <p role="alert" className="mx-6 mt-4 rounded-lg bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700">{error}</p>}
      {editada || abierto === 'nueva' ? (
        <div className="p-6">
          <Formulario key={abierto} dia={dia} tipos={tipos} actividad={editada} guardar={guardar} alGuardar={cerrar} cancelar={lista.length ? () => ver(null) : cerrar} />
        </div>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {lista.map((a) => (
              <li key={a.id} className="flex items-start gap-3 px-6 py-4">
                <span className={cn('mt-1.5 size-3 shrink-0 rounded-full', colorDe(a.tipo.color).punto)} />
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold break-words">{a.titulo}</p>
                  <p className="mt-0.5 text-sm text-muted">{a.tipo.nombre}</p>
                  {a.detalle && <p className="mt-1.5 text-sm break-words whitespace-pre-line text-ink-700">{a.detalle}</p>}
                  <p className="mt-1.5 flex items-center gap-1 text-xs text-muted"><Bell className="size-3.5" />{aviso(a.dias_aviso)}</p>
                </div>
                <button type="button" onClick={() => ver(a.id)} className={btnClass('ghost', 'sm')} title="Modificar">
                  <Pencil className="size-4" /><span className="sr-only">Modificar {a.titulo}</span>
                </button>
                <ActionForm action={eliminar}>
                  <input type="hidden" name="id" value={a.id} />
                  <SubmitButton size="sm" variant="ghost" className="text-brand-600" confirm={`¿Eliminar «${a.titulo}» de este día?`}>
                    <Trash2 className="size-4" /><span className="sr-only">Eliminar {a.titulo}</span>
                  </SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
          <div className="flex justify-end border-t border-line bg-canvas/60 px-6 py-3.5">
            <button type="button" onClick={() => ver('nueva')} className={btnClass('primary')}><Plus className="size-4" /> Agregar</button>
          </div>
        </>
      )}
    </dialog>
  )
}

function Formulario({ dia, tipos, actividad: a, guardar, alGuardar, cancelar }: {
  dia: string; tipos: TipoActividad[]; actividad?: Actividad; guardar: typeof guardarActividad; alGuardar: () => void; cancelar: () => void
}) {
  return (
    <ActionForm action={guardar} onSuccess={alGuardar} className="space-y-4">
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
        <button type="button" onClick={cancelar} className={btnClass('outline')}>{a ? 'Volver' : 'Cancelar'}</button>
        {a ? <SubmitButton soloConCambios>Guardar cambios</SubmitButton>
          : <SubmitButton listo={(d) => String(d.get('titulo') ?? '').trim() !== '' && !!d.get('fecha') && !!d.get('tipo')}>Agregar</SubmitButton>}
      </div>
    </ActionForm>
  )
}
