'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** Vuelve a pedir los datos cuando se regresa a la aplicación (celular): lo que otros registraron mientras tanto. */
export function ActualizarAlVolver() {
  const router = useRouter()
  useEffect(() => {
    const ver = () => { if (document.visibilityState === 'visible') router.refresh() }
    document.addEventListener('visibilitychange', ver)
    return () => document.removeEventListener('visibilitychange', ver)
  }, [router])
  return null
}
