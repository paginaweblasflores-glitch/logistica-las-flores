'use client'

import { useState, useTransition } from 'react'
import { Seleccion } from './seleccion'
import { marcarEnviados } from '../actions'

/**
 * Requerimiento de área (Logística): al descargar o enviar la imagen «Para comprar», los bienes marcados quedan
 * en verde como «Enviado» (se guarda), igual que en el requerimiento del almacén. Si alguno ya se envió, pregunta antes.
 */
export function SeleccionArea({ children, enviados }: { children: React.ReactNode; enviados: { id: string; nombre: string }[] }) {
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()
  const confirmar = (ids: string[]) => {
    const ya = enviados.filter((e) => ids.includes(e.id))
    return !ya.length || window.confirm(`${ya.length === 1 ? `«${ya[0].nombre}» ya se envió` : `${ya.length} de los bienes marcados ya se enviaron`}. ¿Enviarlos de nuevo?`)
  }
  const alListo = (ids: string[]) => startTransition(async () => {
    const r = await marcarEnviados(ids)
    setError(r?.error ?? null)
  })
  return (
    <Seleccion confirmar={confirmar} alListo={alListo}>
      {children}
      {error && <p role="alert" className="fixed right-4 bottom-4 z-50 rounded-lg border border-brand-200 bg-brand-50 px-4 py-2 text-sm text-brand-800 shadow-lg">{error}</p>}
    </Seleccion>
  )
}
