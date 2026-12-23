'use client'

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

const plano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim()

/**
 * Celda con lista desplegable, como la validación de datos de Excel: se escribe para filtrar y se elige con
 * flechas, Enter, Tab o clic. Con `libre` también acepta lo que no está en la lista («+ NUEVO»).
 */
export function CeldaLista({ id, etiqueta, valor, opciones, alCambiar, alEnter, libre, className }: {
  id: string; etiqueta: string; valor: string; opciones: string[]; alCambiar: (v: string) => void; alEnter: () => void; libre?: boolean; className?: string
}) {
  const idLista = useId()
  const [texto, setTexto] = useState<string | null>(null)   // null: no se está escribiendo
  const [abierta, setAbierta] = useState(false)
  const [activa, setActiva] = useState(0)
  const [pos, setPos] = useState<{ left: number; minWidth: number; maxHeight: number; top?: number; bottom?: number } | null>(null)
  const campo = useRef<HTMLInputElement>(null), lista = useRef<HTMLUListElement>(null)

  const buscado = plano(texto ?? ''), exacta = opciones.find((o) => plano(o) === buscado)
  const halladas = buscado ? [...opciones.filter((o) => plano(o).startsWith(buscado)), ...opciones.filter((o) => !plano(o).startsWith(buscado) && plano(o).includes(buscado))] : opciones
  const mostradas = [...halladas.map((o) => ({ valor: o, texto: o })), ...(libre && buscado && !exacta ? [{ valor: texto!.trim().toUpperCase(), texto: `+ ${texto!.trim().toUpperCase()} (nuevo)` }] : [])]
  const ver = abierta && mostradas.length > 0

  useLayoutEffect(() => {
    if (!ver) return
    const ubicar = () => {
      const r = campo.current?.getBoundingClientRect()
      if (!r) return
      const abajo = window.innerHeight - r.bottom, arriba = r.top > abajo
      setPos({ left: Math.min(r.left, window.innerWidth - 260), minWidth: Math.max(r.width, 200), maxHeight: Math.min(320, (arriba ? r.top : abajo) - 12), ...(arriba ? { bottom: window.innerHeight - r.top + 2 } : { top: r.bottom + 2 }) })
    }
    ubicar()
    window.addEventListener('scroll', ubicar, true)
    window.addEventListener('resize', ubicar)
    return () => { window.removeEventListener('scroll', ubicar, true); window.removeEventListener('resize', ubicar) }
  }, [ver])
  useLayoutEffect(() => { if (ver) lista.current?.children[activa]?.scrollIntoView({ block: 'nearest' }) }, [ver, activa])

  function elegir(v: string) {
    setTexto(null)
    setAbierta(false)
    if (v !== valor) alCambiar(v)
  }
  function cerrar() {
    if (texto !== null) {
      if (exacta) elegir(exacta)
      else if (libre || !buscado) elegir(texto.trim().toUpperCase())
      else if (halladas.length === 1) elegir(halladas[0])
      else setTexto(null)   // no está en la lista: vuelve a lo que estaba
    }
    setAbierta(false)
  }
  function teclado(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!abierta) return setAbierta(true)
      const n = mostradas.length
      if (n) setActiva((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + n) % n)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      e.stopPropagation()
      // lo escrito o señalado se toma; en una celda libre y vacía, Enter solo pasa a la siguiente
      if (ver && (texto ? true : !valor && !libre)) elegir(mostradas[activa].valor)
      else cerrar()
      alEnter()
    } else if (e.key === 'Tab') {
      if (ver && texto) elegir(mostradas[activa].valor)
    } else if (e.key === 'Escape' && abierta) {
      e.stopPropagation()
      setTexto(null)
      setAbierta(false)
    }
  }

  return (
    <>
      <input ref={campo} id={id} role="combobox" aria-label={etiqueta} aria-expanded={ver} aria-controls={idLista} aria-autocomplete="list" autoComplete="off" spellCheck={false} value={texto ?? valor} className={className}
        onFocus={(e) => { e.target.select(); setActiva(Math.max(0, opciones.indexOf(valor))); setAbierta(true) }}
        onClick={() => setAbierta(true)}
        onChange={(e) => { setTexto(e.target.value); setActiva(0); setAbierta(true) }}
        onBlur={cerrar} onKeyDown={teclado} />
      {ver && pos && createPortal(
        <ul ref={lista} id={idLista} role="listbox" aria-label={etiqueta} style={pos} className="fixed z-[70] overflow-y-auto rounded-lg border border-line-strong bg-white py-1 text-sm uppercase shadow-xl">
          {mostradas.map((o, i) => (
            <li key={o.texto} role="option" aria-selected={o.valor === valor} onMouseDown={(e) => { e.preventDefault(); elegir(o.valor) }} onMouseEnter={() => setActiva(i)}
              className={cn('cursor-pointer px-3 py-1.5 whitespace-nowrap', i === activa ? 'bg-[#1a7f43] text-white' : o.valor === valor && 'font-bold')}>{o.texto}</li>
          ))}
        </ul>, document.body)}
    </>
  )
}
