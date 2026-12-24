'use client'

import { useState } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { btnClass } from '@/components/ui'
import { agregarPersonal, editarPersonal, quitarPersonal } from '../actions'

export function AgregarPersonal() {
  return (
    <ActionForm action={agregarPersonal} resetOnSuccess className="flex w-[calc(100vw-2rem)] items-center gap-2 sm:w-auto">
      <input name="nombre" required autoComplete="off" placeholder="Apellidos y nombres" aria-label="Apellidos y nombres de la persona nueva" className="field min-w-0 flex-1 uppercase placeholder:normal-case sm:w-80" />
      <SubmitButton listo={(d) => String(d.get('nombre') ?? '').trim() !== ''}><Plus className="size-4" /> Agregar</SubmitButton>
    </ActionForm>
  )
}

/** Nombre de la persona con «Editar»: se corrige en la misma fila. */
export function NombrePersonal({ id, nombre }: { id: string; nombre: string }) {
  const [editando, setEditando] = useState(false)
  if (!editando) return (
    <>
      <span className="min-w-0 flex-1 text-sm font-semibold text-ink-900">{nombre}</span>
      <button type="button" onClick={() => setEditando(true)} className={btnClass('ghost', 'sm')} title="Editar">
        <Pencil className="size-4" /><span className="sr-only">Editar a {nombre}</span>
      </button>
    </>
  )
  return (
    <ActionForm action={editarPersonal} onSuccess={() => setEditando(false)} className="flex min-w-0 flex-1 items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input name="nombre" defaultValue={nombre} required autoFocus autoComplete="off" aria-label="Apellidos y nombres" className="field h-9 min-w-0 flex-1 uppercase" />
      <SubmitButton size="sm" soloConCambios><Check className="size-4" /> Guardar</SubmitButton>
      <button type="button" onClick={() => setEditando(false)} className={btnClass('ghost', 'sm')} title="Cerrar"><X className="size-4" /></button>
    </ActionForm>
  )
}

/** Quitar de la lista (pregunta antes). Sus roturas y descuentos ya registrados se conservan. */
export function QuitarPersonal({ id, nombre }: { id: string; nombre: string }) {
  return (
    <ActionForm action={quitarPersonal}>
      <input type="hidden" name="id" value={id} />
      <SubmitButton size="sm" variant="ghost" className="text-brand-600"
        confirm={`¿Quitar a ${nombre} de la lista?\nSus roturas y descuentos ya registrados se conservan.`}>
        <Trash2 className="size-4" /><span className="sr-only">Quitar a {nombre}</span>
      </SubmitButton>
    </ActionForm>
  )
}
