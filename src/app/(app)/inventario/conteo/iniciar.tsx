'use client'

import { useState } from 'react'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { Select } from '@/components/select'
import { iniciarConteo } from './actions'

const TODOS = 'todos'

/** «Iniciar conteo»: elige el almacén (o todos los que no están en conteo) y el responsable; los congela */
export function IniciarConteo({ almacenes, responsable }: { almacenes: { id: string; nombre: string }[]; responsable: string }) {
  const opciones = almacenes.length > 1 ? [{ id: TODOS, nombre: 'Todos los almacenes' }, ...almacenes] : almacenes
  const [elegido, setElegido] = useState(opciones[0]?.id ?? '')
  const ids = elegido === TODOS ? almacenes.map((a) => a.id) : [elegido].filter(Boolean)
  const cuales = elegido === TODOS ? 'Los almacenes quedarán congelados' : `El ${almacenes.find((a) => a.id === elegido)?.nombre ?? 'almacén'} quedará congelado`
  return (
    <ActionForm action={iniciarConteo} className="card no-print mb-5 flex flex-wrap items-end gap-3 p-4">
      <input type="hidden" name="almacenes" value={ids.join(',')} />
      <label className="min-w-64"><span className="label">Almacén</span>
        <Select options={opciones} value={elegido} onChange={setElegido} ariaLabel="Almacén" /></label>
      <label className="min-w-64 flex-1 sm:max-w-sm"><span className="label">Responsable del almacén</span>
        <input name="responsable" required defaultValue={responsable} className="field" /></label>
      <SubmitButton confirm={`¿Iniciar el conteo? ${cuales}: no se podrán registrar entradas, salidas ni traspasos hasta cerrar o anular el conteo.`}>
        Iniciar conteo
      </SubmitButton>
    </ActionForm>
  )
}
