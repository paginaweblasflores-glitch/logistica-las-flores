'use client'

import { Plus, Trash2 } from 'lucide-react'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { agregarPersonal, quitarPersonal } from '../actions'

export function AgregarPersonal() {
  return (
    <ActionForm action={agregarPersonal} resetOnSuccess className="card flex flex-wrap items-end gap-2 p-4">
      <label className="block min-w-0 flex-1 basis-64">
        <span className="label">Agregar personal</span>
        <input name="nombre" required autoComplete="off" placeholder="Apellidos y nombres" className="field uppercase" />
      </label>
      <SubmitButton listo={(d) => String(d.get('nombre') ?? '').trim() !== ''}><Plus className="size-4" /> Agregar</SubmitButton>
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
