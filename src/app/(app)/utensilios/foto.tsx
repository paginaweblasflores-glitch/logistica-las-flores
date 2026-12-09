'use client'

import { useState } from 'react'
import { Camera, LoaderCircle, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { reducirImagen } from '@/lib/imagen'
import { btnClass } from '@/components/ui'
import { cn } from '@/lib/utils'

/**
 * Foto opcional (del celular o la computadora): se achica en el navegador y se sube directo al bucket «utensilios».
 * Deja la ruta en el campo oculto `foto` del formulario.
 */
export function SubirFoto({ carpeta, actual, etiqueta = 'Foto (opcional)' }: { carpeta: 'catalogo' | 'roturas'; actual?: string | null; etiqueta?: string }) {
  const [ruta, setRuta] = useState('')
  const [vista, setVista] = useState<string | null>(actual ?? null)
  const [estado, setEstado] = useState<'' | 'subiendo' | 'error'>('')

  async function subir(f: File | undefined) {
    if (!f) return
    setEstado('subiendo')
    try {
      const dataUrl = await reducirImagen(f, 600, 0.75)
      const blob = await (await fetch(dataUrl)).blob()
      const path = `${carpeta}/${crypto.randomUUID()}.jpg`
      const { error } = await createClient().storage.from('utensilios').upload(path, blob, { contentType: 'image/jpeg' })
      if (error) throw error
      setRuta(path)
      setVista(dataUrl)
      setEstado('')
    } catch {
      setEstado('error')
    }
  }

  return (
    <div>
      <span className="label">{etiqueta}</span>
      <input type="hidden" name="foto" value={ruta} />
      <div className="flex flex-wrap items-center gap-3">
        {vista && <img src={vista} alt="" className="size-20 rounded-lg border border-line object-cover" />}
        <label className={cn(btnClass('outline'), 'cursor-pointer', estado === 'subiendo' && 'pointer-events-none opacity-60')}>
          {estado === 'subiendo' ? <LoaderCircle className="size-4 animate-spin" /> : <Camera className="size-4" />}
          {estado === 'subiendo' ? 'Subiendo…' : vista ? 'Cambiar foto' : 'Tomar o elegir foto'}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => subir(e.target.files?.[0])} />
        </label>
        {ruta && (
          <button type="button" onClick={() => { setRuta(''); setVista(actual ?? null) }} className={btnClass('ghost', 'sm')}>
            <X className="size-3.5" /> Quitar
          </button>
        )}
        {estado === 'error' && <span className="text-sm text-brand-700">No se pudo subir la foto. Intente de nuevo.</span>}
      </div>
    </div>
  )
}
