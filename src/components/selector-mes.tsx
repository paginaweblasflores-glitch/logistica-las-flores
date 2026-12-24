'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { btnClass } from '@/components/ui'
import { MESES } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useCerrarFuera } from '@/lib/use-cerrar-fuera'

/** Mes de una pantalla: flechas al mes anterior y al siguiente; al tocar el nombre se abren los 12 meses y se cambia de año. */
export function SelectorMes({ mes, hoy, base, anterior, siguiente }: { mes: string; hoy: string; base: string; anterior: string; siguiente: string }) {
  const caja = useRef<HTMLDivElement>(null)
  const [abierto, setAbierto] = useState(false)
  const [anio, setAnio] = useState(Number(mes.slice(0, 4)))
  useCerrarFuera(caja, abierto, () => setAbierto(false), { escape: true })
  const ir = (m: string) => `${base}?mes=${m}`
  const nombre = `${MESES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}`
  const flecha = cn(btnClass('outline'), 'w-10 px-0')
  return (
    <div ref={caja} className="no-print relative flex items-center gap-1.5">
      <Link href={ir(anterior)} className={flecha} aria-label="Mes anterior" title="Mes anterior"><ChevronLeft className="size-4" /></Link>
      <button type="button" aria-expanded={abierto} onClick={() => { setAnio(Number(mes.slice(0, 4))); setAbierto(!abierto) }}
        className={cn(btnClass('outline'), 'w-44 justify-between px-3 text-[15px] font-bold !text-ink-900')}>
        {nombre}<ChevronDown className={cn('size-4 transition-transform', abierto && 'rotate-180')} />
      </button>
      <Link href={ir(siguiente)} className={flecha} aria-label="Mes siguiente" title="Mes siguiente"><ChevronRight className="size-4" /></Link>
      {mes !== hoy.slice(0, 7) && <Link href={base} className={btnClass('ghost')}>Hoy</Link>}
      {abierto && (
        <div className="absolute top-full left-0 z-30 mt-1.5 w-72 rounded-xl border border-line bg-white p-3 shadow-xl">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => setAnio(anio - 1)} disabled={anio <= 2000} className={cn(btnClass('ghost', 'sm'), 'px-2')} aria-label="Año anterior"><ChevronLeft className="size-4" /></button>
            <b className="tabular text-ink-900" aria-live="polite">{anio}</b>
            <button type="button" onClick={() => setAnio(anio + 1)} disabled={anio >= 2099} className={cn(btnClass('ghost', 'sm'), 'px-2')} aria-label="Año siguiente"><ChevronRight className="size-4" /></button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {MESES.map((n, i) => {
              const m = `${anio}-${String(i + 1).padStart(2, '0')}`
              return (
                <Link key={m} href={ir(m)} prefetch={false} onClick={() => setAbierto(false)} aria-current={m === mes ? 'date' : undefined}
                  className={cn('rounded-lg py-2 text-center text-sm font-medium transition-colors',
                    m === mes ? 'bg-brand-600 text-white' : m === hoy.slice(0, 7) ? 'text-brand-700 ring-1 ring-brand-600 ring-inset hover:bg-sand' : 'text-ink-900 hover:bg-sand')}>{n}</Link>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
