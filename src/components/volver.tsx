'use client'

import { useEffect, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'

export type Destino = { href: string; label: string }
export type DestinoVolver = Destino & {
  /** otras listas desde donde también se abre esta pantalla: vuelve a la última que se vio */
  tambien?: Destino[]
}

const CLAVE = 'filtros-de-listas', MAXIMO = 30
/** [pantalla, sus filtros], la última vista al final. Vive en la pestaña: se olvida al cerrarla. */
type Vistas = [ruta: string, filtros: string][]
function leer(): Vistas {
  try { const v = JSON.parse(sessionStorage.getItem(CLAVE) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}

/** Recuerda los filtros con los que se vio cada pantalla (abrirla desde el menú, sin filtros, los borra). */
export function RecordarFiltros() {
  const ruta = usePathname(), filtros = useSearchParams().toString()
  useEffect(() => {
    try { sessionStorage.setItem(CLAVE, JSON.stringify([...leer().filter(([r]) => r !== ruta), [ruta, filtros]].slice(-MAXIMO))) } catch { /* sin almacenamiento: se vuelve sin filtros */ }
  }, [ruta, filtros])
  return null
}

/** A dónde vuelve: la lista de donde se vino, tal como estaba filtrada. */
function destino({ tambien = [], ...principal }: DestinoVolver, actual: string): Destino {
  const vistas = leer()
  const orden = (d: Destino) => vistas.findIndex(([r]) => r === d.href.split('?')[0])
  const d = tambien.reduce((mejor, x) => (orden(x) > orden(mejor) ? x : mejor), principal)
  const [ruta, propios = ''] = d.href.split('?')
  const filtros = vistas[orden(d)]?.[1]
  if (!filtros || ruta === actual) return d
  // si el enlace pide algo fijo (?origen=area), solo sirve lo recordado de esa misma vista
  const q = new URLSearchParams(filtros)
  return [...new URLSearchParams(propios)].every(([k, v]) => q.get(k) === v) ? { ...d, href: `${ruta}?${filtros}` } : d
}

const sinSuscripcion = () => () => {}

/** «‹ Catálogo»: vuelve a la lista con el filtro, la búsqueda y la página que tenía. */
export function Volver(back: DestinoVolver) {
  const actual = usePathname()
  // como texto, para que React compare por valor
  const { href, label } = JSON.parse(useSyncExternalStore(sinSuscripcion,
    () => JSON.stringify(destino(back, actual)), () => JSON.stringify({ href: back.href, label: back.label }))) as Destino
  return (
    <Link href={href} className="no-print mb-1.5 inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-brand-600">
      <ChevronLeft className="size-3.5" /> {label}
    </Link>
  )
}
