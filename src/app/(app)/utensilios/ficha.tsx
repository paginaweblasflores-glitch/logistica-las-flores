'use client'

import { useRouter } from 'next/navigation'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { guardarUtensilio } from './actions'
import { SubirFoto } from './foto'

type Datos = { id?: string; nombre?: string; especificacion?: string | null; marca?: string | null; ubicacion?: string | null; foto?: string | null
  stock?: number; costo?: number | null; contado_at?: string | null }

/** Agregar o corregir un utensilio del área: nombre, especificación, marca, ubicación, foto, cantidad y precio.
 *  Cambiar la cantidad queda registrado como corrección (con lo que había antes). */
export function FichaUtensilio({ area, datos = {}, volver, precio }: { area: string; datos?: Datos; volver: string; precio: boolean }) {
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
      <div className="grid grid-cols-2 gap-4">
        <label className="block">
          <span className="label">Cantidad</span>
          <input name="cantidad" type="number" inputMode="numeric" min="0" step="1" defaultValue={datos.contado_at ? datos.stock : ''} className="field text-right" />
        </label>
        {/* el precio lo pone Logística (Fernanda); el jefe del área solo lo ve */}
        {precio ? (
          <label className="block">
            <span className="label">Precio S/</span>
            <input type="hidden" name="costo_antes" value={datos.costo ?? ''} />
            <input name="costo" type="number" inputMode="decimal" min="0" step="0.01" defaultValue={datos.costo ?? ''} className="field text-right" />
          </label>
        ) : datos.id ? (
          <div><span className="label">Precio S/</span><p className="flex h-10 items-center justify-end px-3 text-sm font-semibold">{datos.costo != null ? datos.costo.toFixed(2) : '—'}</p></div>
        ) : null}
      </div>
      <SubirFoto carpeta="catalogo" actual={datos.foto} etiqueta="Foto" />
      <div className="flex justify-end border-t border-line pt-4">
        {/* como en todo el sistema: al editar, «Guardar cambios» y «Cancelar» aparecen solo si algo cambió */}
        {datos.id
          ? <SubmitButton soloConCambios>Guardar cambios</SubmitButton>
          : <SubmitButton listo={(d) => String(d.get('nombre') ?? '').trim() !== ''}>Agregar utensilio</SubmitButton>}
      </div>
    </ActionForm>
  )
}
