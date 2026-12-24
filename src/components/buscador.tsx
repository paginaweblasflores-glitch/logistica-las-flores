'use client'

import { useRef } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Buscador pequeño que filtra mientras se escribe (la pantalla ya tiene toda su lista); la X lo limpia. */
export function Buscador({ valor, onChange, placeholder, className }: { valor: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  const campo = useRef<HTMLInputElement>(null)
  return (
    <div data-buscador className={cn('no-print relative w-full sm:w-72', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
      <input ref={campo} value={valor} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={`Buscar: ${placeholder}`}
        autoComplete="off" className="field h-9 w-full pr-8 pl-8.5" />
      {valor && (
        <button type="button" onClick={() => { onChange(''); campo.current?.focus() }} aria-label="Borrar búsqueda" title="Borrar búsqueda"
          className="absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 place-items-center rounded text-muted hover:bg-sand hover:text-ink-900"><X className="size-4" /></button>
      )}
    </div>
  )
}
