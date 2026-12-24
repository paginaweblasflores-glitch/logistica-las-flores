'use client'

import { useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { FiltroColumna } from '@/components/filtro-columna'
import { leerFiltro, ponerFiltro } from '@/lib/use-en-direccion'

/**
 * `FiltroColumna` para listas que llegan por páginas desde la base (crecen cada mes): lo marcado va en la dirección
 * (`?clave=a&clave=b`) y el servidor trae esas filas. La casilla responde al instante, sin esperar a la base.
 */
export function FiltroColumnaUrl({ titulo, clave, opciones }: { titulo: string; clave: string; opciones: { id: string; nombre: string }[] }) {
  const router = useRouter(), ruta = usePathname(), direccion = useSearchParams().toString()
  const [marcados, setMarcados] = useState(() => leerFiltro(new URLSearchParams(direccion), clave))
  const [previa, setPrevia] = useState(direccion)
  if (direccion !== previa) { setPrevia(direccion); setMarcados(leerFiltro(new URLSearchParams(direccion), clave)) }

  function cambiar(ids: Set<string> | null) {
    setMarcados(ids)
    const sp = new URLSearchParams(direccion)
    ponerFiltro(sp, clave, ids)
    sp.delete('page')
    router.replace(sp.size ? `${ruta}?${sp}` : ruta, { scroll: false })
  }
  const nombres = (ids: Set<string>) => new Set(opciones.filter((o) => ids.has(o.id)).map((o) => o.nombre))
  return (
    <FiltroColumna titulo={titulo} valores={() => opciones.map((o) => o.nombre)} marcados={marcados && nombres(marcados)}
      onChange={(m) => cambiar(m && new Set(opciones.filter((o) => m.has(o.nombre)).map((o) => o.id)))} />
  )
}
