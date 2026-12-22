'use client'

import { useEffect } from 'react'
import { Printer } from 'lucide-react'
import { btnClass } from '@/components/ui'

/**
 * Imprime la página (o guarda como PDF desde el diálogo del navegador). Se muestra solo cuando el documento
 * ya está listo (adjudicado, aprobado, recibido, cerrado…) y como botón secundario: no compite con la acción del paso.
 * `alAbrir`: además abre la impresión al entrar (llegó con `?imprimir=1`, que se quita para que no se repita al recargar).
 */
export function PrintButton({ label = 'Imprimir / PDF', alAbrir }: { label?: string; alAbrir?: boolean }) {
  useEffect(() => {
    if (!alAbrir) return
    const t = setTimeout(() => {
      window.history.replaceState(null, '', window.location.pathname)
      window.print()
    }, 400)
    return () => clearTimeout(t)
  }, [alAbrir])
  return (
    <button type="button" onClick={() => window.print()} className={btnClass('outline')}>
      <Printer className="size-4" /> {label}
    </button>
  )
}
