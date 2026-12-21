'use client'

import { useRef, useState } from 'react'
import { ImageUp, Trash2 } from 'lucide-react'
import type { Opcion } from '@/lib/queries'
import { btnClass } from '@/components/ui'
import { Select } from '@/components/select'
import { useBorrador } from '@/components/borrador'
import { reducirImagen } from '@/lib/imagen'

/** Negocio y área: las áreas se filtran por el negocio elegido (más las compartidas). */
export function NegocioArea({ locales, areas, localDefault }: { locales: Opcion[]; areas: Opcion[]; localDefault?: string }) {
  const [local, setLocal] = useState(useBorrador('local') ?? localDefault ?? '')
  const opciones = areas.filter((a) => !a.local_id || a.local_id === local)
  return (
    <>
      <label className="md:col-span-2"><span className="label">Negocio (empresa) <span className="req">*</span></span>
        <Select name="local" required value={local} onChange={setLocal} options={locales} placeholder="Seleccione…" />
      </label>
      <label><span className="label">Área solicitante <span className="req">*</span></span>
        <Select key={local} name="area" required disabled={!local} options={opciones} placeholder={local ? 'Seleccione…' : 'Elija el negocio primero'} agregar="area" local={local || null} />
      </label>
    </>
  )
}

/**
 * Quien solicita y su firma (obligatoria): sube la foto o captura de su firma. La hora la pone el servidor al enviar.
 */
export function SolicitanteFirma() {
  const [nombre, setNombre] = useState(useBorrador('solicitante') ?? '')
  const [error, setError] = useState('')
  const [imagen, setImagen] = useState('')
  const archivo = useRef<HTMLInputElement>(null)

  async function subir(f?: File) {
    if (!f) return
    try { setImagen(await reducirImagen(f, 500)); setError('') }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo leer la imagen.') }
    finally { if (archivo.current) archivo.current.value = '' }
  }

  return (
    <>
      <label><span className="label">Responsable que solicita <span className="req">*</span></span>
        <input name="solicitante" required value={nombre} onChange={(e) => setNombre(e.target.value)} className="field" placeholder="Nombres y apellidos" /></label>
      <label><span className="label">Cargo</span><input name="cargo" className="field" placeholder="Jefe de cocina, administrador…" /></label>
      {/* al final de los datos */}
      <div className="order-last md:col-span-3">
        <span className="label">Firma de quien solicita <span className="req">*</span></span>
        <input type="hidden" name="firma_imagen" value={imagen} />
        <input ref={archivo} type="file" accept="image/*" hidden onChange={(e) => subir(e.target.files?.[0])} />
        <div className="flex min-h-12 flex-wrap items-center gap-3">
          {imagen
            ? <><img src={imagen} alt="Firma subida" className="max-h-16 max-w-56 rounded border border-line bg-white object-contain p-1" />
                <button type="button" className={btnClass('ghost', 'sm')} onClick={() => setImagen('')}><Trash2 className="size-3.5" /> Quitar firma</button></>
            : <button type="button" className={btnClass('outline')} onClick={() => archivo.current?.click()}><ImageUp className="size-4" /> Subir firma</button>}
          {error && <span role="alert" className="text-xs font-semibold text-brand-700">{error}</span>}
        </div>
      </div>
    </>
  )
}
