'use client'

import { useRouter } from 'next/navigation'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { guardarUtensilio } from './actions'
import { SubirFoto } from './foto'

type Datos = { id?: string; nombre?: string; especificacion?: string | null; marca?: string | null; ubicacion?: string | null; foto?: string | null }

/** Agregar o corregir un utensilio del área: nombre, especificación, marca, ubicación y foto. */
export function FichaUtensilio({ area, datos = {}, volver }: { area: string; datos?: Datos; volver: string }) {
  const router = useRouter()
  return (
    <ActionForm action={guardarUtensilio} onSuccess={() => router.push(volver)} className="card grid max-w-2xl gap-4 p-5">
      <input type="hidden" name="id" value={datos.id ?? ''} />
      <input type="hidden" name="area" value={area} />
      <label className="block">
        <span className="label">Nombre *</span>
        <input name="nombre" required defaultValue={datos.nombre ?? ''} placeholder="Ej.: VASO DE VIDRIO" className="field uppercase" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">Especificación</span>
          <input name="especificacion" defaultValue={datos.especificacion ?? ''} placeholder="Medida, material, color" className="field uppercase" />
        </label>
        <label className="block">
          <span className="label">Marca</span>
          <input name="marca" defaultValue={datos.marca ?? ''} className="field uppercase" />
        </label>
      </div>
      <label className="block">
        <span className="label">Ubicación</span>
        <input name="ubicacion" defaultValue={datos.ubicacion ?? ''} placeholder="Dónde se guarda" className="field uppercase" />
      </label>
      <SubirFoto carpeta="catalogo" actual={datos.foto} etiqueta="Foto" />
      <div className="flex justify-end border-t border-line pt-4">
        <SubmitButton>{datos.id ? 'Guardar cambios' : 'Agregar utensilio'}</SubmitButton>
      </div>
    </ActionForm>
  )
}
