'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, ListFilter, Search } from 'lucide-react'
import { btnClass } from '@/components/ui'
import { useCerrarFuera } from '@/lib/use-cerrar-fuera'
import { cn } from '@/lib/utils'

/** sin tildes ni mayúsculas, para buscar */
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const nombre = (v: string) => v || '(Vacías)'
const ANCHO = 270, ALTO = 390

/**
 * Filtro de Excel en el encabezado de una tabla: el título abre la lista de valores de esa columna, con casillas.
 * `marcados`: los valores que se ven (null = todos). `valores` se calcula recién al abrir.
 */
export function FiltroColumna({ titulo, valores: calcular, marcados, onChange, sobreColor }: {
  /** en una cabecera de color (las hojas de Producción): el botón ocupa todo el título */
  sobreColor?: boolean
  titulo: string; valores: () => string[]; marcados: Set<string> | null; onChange: (v: Set<string> | null) => void
}) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const [valores, setValores] = useState<string[]>([])
  const [busca, setBusca] = useState('')
  const boton = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const cerrando = useRef(false)
  const abierto = pos !== null
  const conBusqueda = valores.length > 8      // en una lista corta, buscar estorba

  function ubicar() {
    const r = boton.current!.getBoundingClientRect()
    setPos({ top: Math.max(8, Math.min(r.bottom + 6, window.innerHeight - ALTO)), left: Math.max(8, Math.min(r.left, window.innerWidth - ANCHO - 8)) })
  }
  // la lista se dibuja encima de todo (la tabla la cortaría) y sigue a su encabezado si la tabla se desplaza
  useEffect(() => {
    if (!abierto) return
    const mover = (e: Event) => { if (!panel.current?.contains(e.target as Node)) ubicar() }
    window.addEventListener('scroll', mover, true)
    return () => window.removeEventListener('scroll', mover, true)
  }, [abierto])
  useCerrarFuera(panel, abierto, () => setPos(null), { escape: true })

  const visibles = busca.trim() ? valores.filter((v) => norm(nombre(v)).includes(norm(busca))) : valores
  function alternar(v: string) {
    const s = new Set(marcados ?? valores)
    if (!s.delete(v)) s.add(v)
    onChange(valores.every((x) => s.has(x)) ? null : s)
  }
  function soloLoBuscado() {
    if (!busca.trim() || !visibles.length) return
    onChange(new Set(visibles)); setPos(null)
  }

  return (
    <>
      <button ref={boton} type="button" aria-label={`Filtrar ${titulo}`} aria-expanded={abierto}
        // si estaba abierta, ya se cerró al presionar (clic fuera de la lista): que el clic no la vuelva a abrir
        onMouseDown={() => { cerrando.current = abierto }}
        onClick={() => { if (abierto || cerrando.current) { cerrando.current = false; setPos(null); return } setValores(calcular()); setBusca(''); ubicar() }}
        className={sobreColor ? cn('flex h-full w-full items-center justify-center gap-0.5 font-bold uppercase hover:bg-black/15', marcados && 'bg-black/30')
          : cn('-mx-1.5 inline-flex items-center gap-1 rounded px-1.5 py-1 font-semibold hover:bg-black/5', marcados && 'text-brand-700')}>
        {titulo}
        {marcados ? <ListFilter className="size-3.5 shrink-0" /> : <ChevronDown className={cn('size-3.5 shrink-0', !sobreColor && 'text-muted')} />}
      </button>
      {pos && createPortal(
        <div ref={panel} role="dialog" aria-label={`Filtro de ${titulo}`} style={{ ...pos, width: ANCHO }}
          className="fixed z-[70] rounded-xl border border-line bg-white text-sm text-ink-900 shadow-2xl">
          {conBusqueda && (
            <div className="relative border-b border-line p-2">
              <Search className="pointer-events-none absolute top-1/2 left-4.5 size-4 -translate-y-1/2 text-subtle" />
              <input autoFocus value={busca} onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') soloLoBuscado() }}
                placeholder="Buscar" aria-label={`Buscar en ${titulo}`} autoComplete="off" className="field h-9 pl-9" />
            </div>
          )}
          <ul className="max-h-64 overflow-y-auto py-1">
            {!busca.trim() && (
              <li><Casilla marcada={!marcados} onChange={() => onChange(marcados ? null : new Set())} className="font-semibold">(Seleccionar todo)</Casilla></li>
            )}
            {visibles.map((v) => <li key={v}><Casilla marcada={!marcados || marcados.has(v)} onChange={() => alternar(v)}>{nombre(v)}</Casilla></li>)}
            {!visibles.length && <li className="px-3 py-3 text-muted">Sin coincidencias</li>}
          </ul>
          <div className="flex justify-end border-t border-line p-2">
            {conBusqueda && <button type="button" disabled={!busca.trim() || !visibles.length} onClick={soloLoBuscado} className={cn(btnClass('ghost', 'sm'), 'mr-auto text-brand-700 disabled:opacity-40')}>Solo lo buscado</button>}
            <button type="button" onClick={() => { onChange(null); setPos(null) }} className={btnClass('ghost', 'sm')}>Quitar filtro</button>
          </div>
        </div>, document.body)}
    </>
  )
}

function Casilla({ marcada, onChange, children, className }: { marcada: boolean; onChange: () => void; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-2.5 px-3 py-1.5 hover:bg-canvas', className)}>
      <input type="checkbox" checked={marcada} onChange={onChange} className="mt-0.5 size-4 shrink-0 accent-brand-600" />
      <span className="min-w-0 break-words">{children}</span>
    </label>
  )
}
