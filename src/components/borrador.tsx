'use client'

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { FilePen, Trash2 } from 'lucide-react'
import { btnClass } from '@/components/ui'

/**
 * Borrador de un formulario (salida, entrada, traspaso, requerimiento): lo escrito se guarda solo en este
 * navegador mientras se trabaja; si se sale a otra pantalla o se recarga, al volver se recupera tal cual.
 * Al registrar con éxito se borra. En la lista de cada módulo, <AvisoBorrador/> ofrece «Continuar» o «Descartar».
 *
 * Clave: «usuario|almacén elegido|tipo…» (un borrador por usuario, almacén y tipo de formulario).
 */
type Guardado = { url: string; guardado: number; campos: Record<string, string> }
const PREFIJO = 'borrador:'

function leer(clave: string): Guardado | null {
  try { const t = localStorage.getItem(PREFIJO + clave); return t ? JSON.parse(t) as Guardado : null } catch { return null }
}
function borrar(clave: string) { try { localStorage.removeItem(PREFIJO + clave) } catch { /* sin almacenamiento */ } }
function guardar(clave: string, g: Guardado) {
  try { localStorage.setItem(PREFIJO + clave, JSON.stringify(g)) } catch {
    // muy grande (fotos): se guarda sin las fotos de los bienes
    try {
      const lineas = g.campos.lineas ? JSON.stringify((JSON.parse(g.campos.lineas) as Record<string, unknown>[]).map((l) => ({ ...l, imagen: '' }))) : undefined
      localStorage.setItem(PREFIJO + clave, JSON.stringify({ ...g, campos: { ...g.campos, ...(lineas ? { lineas } : {}) } }))
    } catch { /* sin espacio: no se guarda */ }
  }
}

/** Lo que el formulario tenía escrito (por nombre de campo); undefined si no hay borrador. */
const Ctx = createContext<Record<string, string> | null>(null)
export const useBorrador = (name?: string | null) => {
  const c = useContext(Ctx)
  return name && c ? c[name] : undefined
}

/** Los campos del formulario: lo que no cuenta como «escrito» (internos de Next, fotos de archivo, valores iniciales). */
function campos(form: HTMLFormElement) {
  const out: Record<string, string> = {}
  for (const [k, v] of new FormData(form).entries()) {
    if (typeof v !== 'string' || k.startsWith('$') || k in out) continue
    out[k] = v
  }
  // «fecha» igual a su valor inicial = no se cambió (al recuperar, se usa la hora del momento)
  for (const k of Object.keys(out)) if (k.endsWith('_inicial') && out[k.slice(0, -8)] === out[k]) delete out[k.slice(0, -8)]
  return out
}

export function Borrador({ clave, children }: { clave: string; children: React.ReactNode }) {
  const caja = useRef<HTMLDivElement>(null)
  const [recuperado, setRecuperado] = useState<Record<string, string> | null>(null)
  const [version, setVersion] = useState(0)

  // 1) al abrir: si hay borrador, se vuelven a montar los campos con lo que tenían
  useEffect(() => {
    const g = leer(clave)
    // lo guardado está en el navegador (el servidor no lo conoce): se lee después de mostrar la página
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (g && Object.keys(g.campos).length) { setRecuperado(g.campos); setVersion(1) }
  }, [clave])

  // 2) los campos simples (texto, fecha, número) se rellenan directamente; los demás leen el borrador al iniciar
  useEffect(() => {
    const form = caja.current?.closest('form')
    if (!form || !recuperado) return
    for (const [k, v] of Object.entries(recuperado)) {
      const el = form.elements.namedItem(k)
      if ((el instanceof HTMLInputElement && el.type !== 'hidden' && el.type !== 'file' && el.type !== 'checkbox' && el.type !== 'radio') || el instanceof HTMLTextAreaElement) el.value = v
    }
  }, [recuperado, version])

  // 3) mientras se trabaja: cada segundo (y al salir o recargar) se guarda lo escrito
  useEffect(() => {
    const form = caja.current?.closest('form')
    if (!form) return
    const inicial = JSON.stringify(campos(form))
    // la dirección del formulario, tomada al abrirlo: al salir por el menú, la del navegador ya es la de la otra pantalla
    const url = location.pathname + location.search
    let enviando = false
    // solo se guarda si se trabajó en el formulario (al abrir o al recuperarlo no se toca el borrador)
    let tocado = false
    const tomar = () => {
      if (enviando || !tocado) return
      const c = campos(form)
      // se dejó todo como al abrir (se quitó lo escrito): ya no hay borrador
      if (JSON.stringify(c) === inicial && version === 0) { borrar(clave); return }
      guardar(clave, { url, guardado: Date.now(), campos: c })
    }
    const alTocar = () => { tocado = true }
    form.addEventListener('input', alTocar)
    form.addEventListener('change', alTocar)
    form.addEventListener('click', alTocar)
    const intervalo = setInterval(tomar, 1000)
    // al registrar se deja de guardar; si el registro falla (el formulario marca «error»), se sigue guardando
    const alEnviar = () => { tomar(); enviando = true }
    const obs = new MutationObserver(() => { if (form.dataset.resultado === 'error') enviando = false })
    obs.observe(form, { attributes: true, attributeFilter: ['data-resultado'] })
    form.addEventListener('submit', alEnviar)
    window.addEventListener('pagehide', tomar)
    return () => {
      clearInterval(intervalo); obs.disconnect()
      form.removeEventListener('submit', alEnviar)
      form.removeEventListener('input', alTocar)
      form.removeEventListener('change', alTocar)
      form.removeEventListener('click', alTocar)
      window.removeEventListener('pagehide', tomar)
      // se fue de la pantalla después de registrar con éxito: el borrador ya no sirve
      if (enviando) borrar(clave)
      else tomar()
    }
  }, [clave, version])

  return <Ctx.Provider value={recuperado}><div ref={caja} key={version} className="contents">{children}</div></Ctx.Provider>
}

const hace = (ms: number) => { const m = Math.round(ms / 60000); return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días` }

/** En la lista del módulo: «Tiene una salida sin terminar · Continuar · Descartar» (los borradores que empiezan con `prefijo`). */
export function AvisoBorrador({ prefijo, nombre, nueva }: { prefijo: string; nombre: string
  /** el formulario del módulo («/salidas/nueva»): «Continuar» siempre lleva a un formulario */
  nueva: string }) {
  const [lista, setLista] = useState<{ clave: string; g: Guardado }[]>([])
  const [ahora, setAhora] = useState(0)
  useEffect(() => {
    const out: { clave: string; g: Guardado }[] = []
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (!k?.startsWith(PREFIJO + prefijo)) continue
        const g = leer(k.slice(PREFIJO.length))
        if (g) out.push({ clave: k.slice(PREFIJO.length), g })
      }
    } catch { /* sin almacenamiento */ }
    // lo guardado está en el navegador (el servidor no lo conoce): se lee después de mostrar la página
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLista(out.sort((a, b) => b.g.guardado - a.g.guardado))
    setAhora(Date.now())
  }, [prefijo])
  if (!lista.length) return null
  return (
    <div className="no-print mb-5 space-y-2">
      {lista.map(({ clave, g }) => {
        let items = 0
        try { items = (JSON.parse(g.campos.lineas ?? '[]') as unknown[]).length } catch { /* sin productos */ }
        const quien = g.campos.recibe || g.campos.area || g.campos.solicitante || ''
        return (
          <div key={clave} className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
            <FilePen className="size-5 shrink-0 text-amber-700" />
            <span className="min-w-0 flex-1"><b>Tiene {nombre} sin terminar</b>
              <span className="block text-xs text-ink-700">{[quien, items ? `${items} ${items === 1 ? 'producto' : 'productos'}` : '', hace(ahora - g.guardado)].filter(Boolean).join(' · ')}</span></span>
            {/* la dirección guardada si es la de un formulario; si no (borradores guardados antes del arreglo), el del módulo */}
            <Link href={/\/nuev[ao](\/|\?|$)/.test(g.url) ? g.url : nueva} className={btnClass('primary', 'sm')}>Continuar</Link>
            <button type="button" className={btnClass('ghost', 'sm')} onClick={() => {
              if (!window.confirm(`¿Descartar ${nombre} sin terminar? Se borra lo que tenía escrito.`)) return
              borrar(clave); setLista((l) => l.filter((x) => x.clave !== clave))
            }}><Trash2 className="size-3.5" /> Descartar</button>
          </div>
        )
      })}
    </div>
  )
}
