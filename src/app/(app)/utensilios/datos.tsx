import 'server-only'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getPanel } from '@/lib/session'
import { cn } from '@/lib/utils'
import type { AreaUt } from '@/lib/utensilios'

/**
 * Áreas que ve el usuario y la elegida. El jefe ve solo la suya (la base filtra); Logística ve las 5 y elige
 * con `?area=` (sin elegir: la primera, o todas con `porDefecto = 'todas'`).
 */
export async function areaElegida(param: string | undefined, porDefecto: 'primera' | 'todas' = 'primera') {
  const supabase = await createClient()
  const [panel, { data, error }] = await Promise.all([
    getPanel(),
    supabase.from('utensilio_area').select('id, nombre').eq('activo', true).order('orden'),
  ])
  if (error) throw error
  const areas = (data ?? []) as AreaUt[]
  const jefe = panel === 'utensilios'
  const area = jefe ? areas[0] ?? null
    : areas.find((a) => a.id === param) ?? (porDefecto === 'primera' && param !== 'todas' ? areas[0] ?? null : null)
  return { jefe, areas, area }
}

/** Botones de área (solo Logística): Salón · Bar · Repostería · Azafate · Cocina (y «Todas» si se permite). */
export function ChipsArea({ areas, actual, ruta, todas, extra = '' }: {
  areas: AreaUt[]; actual: string | null; ruta: string; todas?: boolean; extra?: string
}) {
  const chip = (id: string | null, nombre: string) => (
    <Link key={id ?? 'todas'} href={`${ruta}?area=${id ?? 'todas'}${extra}`}
          className={cn('rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors',
            actual === id ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink-700 hover:border-brand-300')}>
      {nombre}
    </Link>
  )
  return (
    <div className="no-print mb-4 flex flex-wrap gap-2">
      {todas && chip(null, 'Todas')}
      {areas.map((a) => chip(a.id, a.nombre))}
    </div>
  )
}
