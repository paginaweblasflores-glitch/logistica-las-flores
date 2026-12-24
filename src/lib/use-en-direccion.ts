'use client'

import { useEffect, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

/**
 * La búsqueda y los filtros de una lista que ya está completa en la pantalla: responden al instante y quedan también en
 * la dirección. Al volver de una ficha la lista sigue igual, y al abrirla desde el menú sale completa.
 * `leer`: los saca de la dirección. `poner`: los escribe en ella (sin tocar lo demás, p. ej. el área elegida).
 */
export function useEnDireccion<T>(leer: (sp: URLSearchParams) => T, poner: (sp: URLSearchParams, vista: T) => void) {
  const ruta = usePathname(), direccion = useSearchParams().toString()
  const [vista, setVista] = useState(() => leer(new URLSearchParams(direccion)))
  const [previa, setPrevia] = useState(direccion)
  const [escrita, setEscrita] = useState(direccion)   // lo último que puso esta pantalla
  if (direccion !== previa) {
    setPrevia(direccion)
    if (direccion !== escrita) { setEscrita(direccion); setVista(leer(new URLSearchParams(direccion))) }   // la cambió otro: el menú, «volver»
  }
  const sp = new URLSearchParams(direccion)
  poner(sp, vista)
  const nueva = sp.toString()
  useEffect(() => {
    if (nueva === escrita) return
    const t = setTimeout(() => { setEscrita(nueva); window.history.replaceState(null, '', nueva ? `${ruta}?${nueva}` : ruta) }, 250)
    return () => clearTimeout(t)
  }, [nueva, escrita, ruta])
  return [vista, setVista] as const
}

/** Escribe un dato en la dirección; vacío = lo quita. */
export function ponerEn(sp: URLSearchParams, clave: string, valor: string) {
  if (valor.trim()) sp.set(clave, valor)
  else sp.delete(clave)
}
/** Un filtro de encabezado: los valores que se ven (null = todos). Sin ninguno marcado queda «clave=», que sigue siendo un filtro. */
export const leerFiltro = (sp: URLSearchParams, clave: string) => (sp.has(clave) ? new Set(sp.getAll(clave).filter(Boolean)) : null)
export function ponerFiltro(sp: URLSearchParams, clave: string, marcados: Set<string> | null | undefined) {
  sp.delete(clave)
  if (marcados) for (const v of marcados.size ? marcados : ['']) sp.append(clave, v)
}

const leerQ = (sp: URLSearchParams) => sp.get('q') ?? ''
const ponerQ = (sp: URLSearchParams, q: string) => ponerEn(sp, 'q', q)
/** Solo el buscador (`?q=`). */
export const useBusqueda = () => useEnDireccion(leerQ, ponerQ)
