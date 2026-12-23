'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { marcarFuncion } from '../actions'
import { ESTILO, type Estado } from './estilo'

type Funcion = { id: string; nombre: string; frecuencia: 'diaria' | 'semanal' | 'mensual' }
const SIGUIENTE: Record<string, Estado | null> = { '': 'ok', ok: 'proceso', proceso: 'no', no: null }
const GRUPOS = [{ id: 'diaria', nombre: 'Diarias' }, { id: 'semanal', nombre: 'Semanales' }, { id: 'mensual', nombre: 'Del mes' }] as const
const DIAS = ['D', 'L', 'M', 'M', 'J', 'V', 'S']

/** Cuadrícula del mes: cada clic en un día cambia vacío → OK → en proceso → no se realizó → vacío. */
export function GrillaDiagrama({ mes, funciones, marcas, hoy }: {
  mes: string; funciones: Funcion[]; marcas: Record<string, Estado>; hoy: string
}) {
  const [m, setM] = useState(marcas)
  // celdas guardándose: no se vuelven a cambiar hasta que responda la anterior (sin clics que se pisen)
  const [enCurso, setEnCurso] = useState<Record<string, boolean>>({})
  const [, start] = useTransition()
  const [y, mm] = mes.split('-').map(Number)
  const dias = Array.from({ length: new Date(y, mm, 0).getDate() }, (_, i) => i + 1)
  const fecha = (d: number) => `${mes}-${String(d).padStart(2, '0')}`

  const marcar = (f: string, d: number) => {
    if (fecha(d) > hoy) return
    const k = `${f}|${fecha(d)}`
    if (enCurso[k]) return
    const antes = m[k], nuevo = SIGUIENTE[antes ?? '']
    const poner = (v: Estado | undefined) => setM((s) => { const c = { ...s }; if (v) c[k] = v; else delete c[k]; return c })
    poner(nuevo ?? undefined)
    setEnCurso((s) => ({ ...s, [k]: true }))
    start(async () => {
      // si no se guardó (error o sin conexión), la celda vuelve a lo que estaba en ESA celda
      try {
        const r = await marcarFuncion(f, fecha(d), nuevo)
        if (r?.error) { toast.error(r.error); poner(antes) }
      } catch {
        toast.error('No se pudo guardar la marca. Revise su conexión.'); poner(antes)
      } finally {
        setEnCurso((s) => { const c = { ...s }; delete c[k]; return c })
      }
    })
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr>
            <th className="th sticky left-0 z-10 min-w-72 bg-canvas text-center">Funciones</th>
            {dias.map((d) => {
              const dow = new Date(y, mm - 1, d).getDay()
              return <th key={d} className={cn('th w-8 px-0 text-center', dow === 0 && 'text-brand-600', fecha(d) === hoy && 'bg-brand-50')}>
                <span className="block text-[10px] font-normal">{DIAS[dow]}</span>{d}</th>
            })}
            <th className="th text-center">Cumplido</th>
          </tr>
        </thead>
        <tbody>
          {GRUPOS.map((g) => {
            const fs = funciones.filter((f) => f.frecuencia === g.id)
            if (!fs.length) return null
            return [
              <tr key={g.id}><td colSpan={dias.length + 2} className="bg-ink-900 px-3 py-1.5 text-[11px] font-bold tracking-wide text-white uppercase">{g.nombre}</td></tr>,
              ...fs.map((f) => {
                const hechos = dias.filter((d) => m[`${f.id}|${fecha(d)}`] === 'ok').length
                const marcados = dias.filter((d) => m[`${f.id}|${fecha(d)}`]).length
                return (
                  <tr key={f.id} className="border-b border-line">
                    <td className="sticky left-0 z-10 bg-white px-3 py-1.5 text-[12px] leading-snug">{f.nombre}</td>
                    {dias.map((d) => {
                      const e = m[`${f.id}|${fecha(d)}`]
                      return (
                        <td key={d} className="border-l border-line p-0.5 text-center">
                          <button type="button" onClick={() => marcar(f.id, d)} disabled={fecha(d) > hoy}
                            aria-label={`${f.nombre}, día ${d}: ${e ? ESTILO[e].texto : 'sin marcar'}`}
                            className={cn('h-7 w-full rounded text-[10px] font-bold', e ? ESTILO[e].clase : 'hover:bg-canvas', (fecha(d) > hoy) && 'cursor-default')}>
                            {e ? ESTILO[e].texto : ''}
                          </button>
                        </td>
                      )
                    })}
                    <td className="px-3 text-right font-semibold tabular whitespace-nowrap">{marcados ? `${hechos} de ${marcados}` : '—'}</td>
                  </tr>
                )
              }),
            ]
          })}
        </tbody>
      </table>
    </div>
  )
}
