'use client'

import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, LoaderCircle, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { reducirImagen } from '@/lib/imagen'
import { btnClass } from '@/components/ui'
import { cn } from '@/lib/utils'

/**
 * Foto del utensilio o de la rotura. Se pone de cuatro formas: arrastrándola al recuadro, pegándola (Ctrl+V),
 * eligiéndola de la computadora o el celular, o tomándola con la cámara. Se achica en el navegador (600 px)
 * y se sube directo al bucket «utensilios»; la ruta queda en el campo oculto `foto` del formulario.
 */
export function SubirFoto({ carpeta, actual, etiqueta = 'Foto (opcional)' }: { carpeta: 'catalogo' | 'roturas'; actual?: string | null; etiqueta?: string }) {
  const [ruta, setRuta] = useState('')
  const [vista, setVista] = useState<string | null>(actual ?? null)
  const [estado, setEstado] = useState<'' | 'subiendo' | 'error'>('')
  const [error, setError] = useState('')
  const [encima, setEncima] = useState(false)
  const elegir = useRef<HTMLInputElement>(null)
  const camara = useRef<HTMLInputElement>(null)

  async function subir(f: File | undefined | null) {
    if (!f) return
    if (!f.type.startsWith('image/')) { setEstado('error'); setError('Solo imágenes (foto o captura).'); return }
    setEstado('subiendo')
    try {
      const dataUrl = await reducirImagen(f, 600, 0.75)
      const blob = await (await fetch(dataUrl)).blob()
      const path = `${carpeta}/${crypto.randomUUID()}.jpg`
      const { error: e } = await createClient().storage.from('utensilios').upload(path, blob, { contentType: 'image/jpeg' })
      if (e) throw e
      setRuta(path)
      setVista(dataUrl)
      setEstado('')
    } catch {
      setEstado('error')
      setError('No se pudo subir la foto. Intente de nuevo.')
    }
  }

  // pegar (Ctrl+V) una imagen copiada en cualquier parte de la pantalla; si se pega texto en un campo, no se toca
  const alPegar = useRef(subir)
  useEffect(() => { alPegar.current = subir })
  useEffect(() => {
    const pegar = (e: ClipboardEvent) => {
      const img = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
      if (!img) return
      e.preventDefault()
      alPegar.current(img)
    }
    window.addEventListener('paste', pegar)
    return () => window.removeEventListener('paste', pegar)
  }, [])

  const subiendo = estado === 'subiendo'
  return (
    <div>
      <span className="label">{etiqueta}</span>
      <input type="hidden" name="foto" value={ruta} />
      <input ref={elegir} type="file" accept="image/*" className="sr-only" onChange={(e) => { subir(e.target.files?.[0]); e.target.value = '' }} />
      {/* en el celular abre directo la cámara de atrás */}
      <input ref={camara} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { subir(e.target.files?.[0]); e.target.value = '' }} />
      <div
        onDragOver={(e) => { e.preventDefault(); setEncima(true) }} onDragLeave={() => setEncima(false)}
        onDrop={(e) => { e.preventDefault(); setEncima(false); subir(e.dataTransfer.files?.[0]) }}
        className={cn('flex flex-wrap items-center gap-4 rounded-xl border-2 border-dashed p-3 transition-colors',
          encima ? 'border-brand-600 bg-brand-50' : 'border-line')}>
        <span className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-white">
          {subiendo ? <LoaderCircle className="size-6 animate-spin text-muted" />
            : vista ? <img src={vista} alt="" className="size-full object-contain" />
            : <ImagePlus className="size-7 text-subtle" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={subiendo} onClick={() => camara.current?.click()} className={btnClass('outline', 'sm')}>
              <Camera className="size-3.5" /> Tomar foto
            </button>
            <button type="button" disabled={subiendo} onClick={() => elegir.current?.click()} className={btnClass('outline', 'sm')}>
              <ImagePlus className="size-3.5" /> {vista ? 'Cambiar foto' : 'Elegir foto'}
            </button>
            {ruta && (
              <button type="button" onClick={() => { setRuta(''); setVista(actual ?? null) }} className={btnClass('ghost', 'sm')}>
                <X className="size-3.5" /> Quitar
              </button>
            )}
          </div>
          <p className="mt-2 text-xs text-muted">
            {subiendo ? 'Subiendo…' : 'También puede arrastrar la imagen a este recuadro o pegarla con Ctrl+V.'}
          </p>
          {estado === 'error' && <p className="mt-1 text-sm text-brand-700">{error}</p>}
        </div>
      </div>
    </div>
  )
}
