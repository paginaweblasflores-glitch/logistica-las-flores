'use client'

import { useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { btnClass } from '@/components/ui'
import { Select } from '@/components/select'
import { MESES } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { ModoReporte, RangoReporte } from '@/lib/periodo'

const MODOS: { id: ModoReporte; nombre: string }[] = [{ id: 'mes', nombre: 'Por mes' }, { id: 'anio', nombre: 'Por año' }, { id: 'rango', nombre: 'Entre fechas' }]

/** Periodo de Reportes: por mes, por año o entre fechas. */
export function PeriodoReporte({ rango, hoy }: { rango: RangoReporte; hoy: string }) {
  const router = useRouter(), ruta = usePathname()
  const [modo, setModo] = useState(rango.modo)
  const [anioHoy, mesHoy] = hoy.split('-').map(Number)
  const ir = (p: Record<string, string | number>) => router.push(`${ruta}?${new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)]))}`, { scroll: false })
  const elegir = (m: ModoReporte) => {
    setModo(m)
    if (m === 'mes') ir({ modo: m, anio: rango.anio, mes: rango.mes })
    if (m === 'anio') ir({ modo: m, anio: rango.anio })
  }
  const anios = Array.from({ length: anioHoy - 2025 }, (_, i) => String(anioHoy - i))
  const meses = MESES.map((nombre, i) => ({ id: String(i + 1), nombre })).filter((m) => rango.anio < anioHoy || Number(m.id) <= mesHoy)

  return (
    <div className="card no-print mb-3 flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="flex rounded-lg border border-line bg-canvas p-0.5" role="group" aria-label="Tipo de periodo">
        {MODOS.map((m) => (
          <button key={m.id} type="button" aria-pressed={modo === m.id} onClick={() => elegir(m.id)}
            className={cn('rounded-md px-3 py-1.5 text-xs font-semibold transition-colors', modo === m.id ? 'bg-brand-600 text-white' : 'text-muted hover:text-ink-900')}>{m.nombre}</button>
        ))}
      </div>
      {modo === 'mes' && <Select key={`m${rango.mes}`} value={String(rango.mes)} onChange={(v) => ir({ modo: 'mes', anio: rango.anio, mes: v })} required options={meses} className="w-40" ariaLabel="Mes" />}
      {modo !== 'rango' && <Select key={`a${rango.anio}`} value={String(rango.anio)} onChange={(v) => ir(modo === 'mes' ? { modo, anio: v, mes: rango.mes } : { modo, anio: v })} required options={anios.map((a) => ({ id: a, nombre: a }))} className="w-28" ariaLabel="Año" />}
      {modo === 'rango' && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          ir({ modo: 'rango', desde: String(f.get('desde')), hasta: String(f.get('hasta')) })
        }}>
          <input type="date" name="desde" required max={hoy} defaultValue={rango.desde} className="field w-40" aria-label="Desde" />
          <span className="text-sm text-muted">al</span>
          <input type="date" name="hasta" required max={hoy} defaultValue={rango.hasta} className="field w-40" aria-label="Hasta" />
          <button className={btnClass('dark')}>Ver</button>
        </form>
      )}
    </div>
  )
}
