'use client'

import { useMemo, useState, useTransition } from 'react'
import { Check, LoaderCircle, Search } from 'lucide-react'
import { fmtQty, fmtSoles } from '@/lib/format'
import { cn } from '@/lib/utils'
import { guardarConteo } from './actions'

export type FilaConteo = { id: string; codigo: number | null; producto: string; unidad: string; grupo: string
  stock: number; precio: number; fisica: number | null; obs: string | null }

type Edicion = { fisica: string; precio: string; obs: string }
const aTexto = (f: FilaConteo): Edicion => ({ fisica: f.fisica === null ? '' : String(Number(f.fisica)), precio: String(Number(f.precio)), obs: f.obs ?? '' })
const num = (t: string) => (t.trim() === '' ? null : Number(t.replace(',', '.')))

/**
 * La tabla del conteo: se escribe la cantidad física (y la observación o el precio si hace falta); al salir de la
 * casilla se guarda. El sistema saca la diferencia y el descuento (faltante × precio) y, abajo, el total a descontar.
 * Los sobrantes se muestran pero no restan. Al imprimir salen los valores, sin casillas.
 */
export function TablaConteo({ conteo, filas, editable, responsable }: { conteo: string; filas: FilaConteo[]; editable: boolean; responsable: string }) {
  const [datos, setDatos] = useState<Record<string, Edicion>>(() => Object.fromEntries(filas.map((f) => [f.id, aTexto(f)])))
  const [guardado, setGuardado] = useState<Record<string, Edicion>>(datos)
  const [estado, setEstado] = useState<'' | 'ok' | 'error'>('')
  const [error, setError] = useState('')
  const [busca, setBusca] = useState('')
  const [guardando, startTransition] = useTransition()

  const cambiar = (id: string, campo: keyof Edicion, v: string) => setDatos((d) => ({ ...d, [id]: { ...d[id], [campo]: v } }))
  // al salir de la fila: solo lo que cambió
  function guardar(id: string) {
    const a = datos[id], b = guardado[id]
    if (a.fisica === b.fisica && a.precio === b.precio && a.obs === b.obs) return
    const fis = num(a.fisica), pre = num(a.precio)
    if ((fis !== null && (Number.isNaN(fis) || fis < 0)) || (pre !== null && (Number.isNaN(pre) || pre < 0))) {
      setEstado('error'); setError('Escriba un número válido (0 o más).'); return
    }
    const item: { id: string; cantidad_fisica?: string; observacion?: string; precio?: string } = { id }
    if (a.fisica !== b.fisica) item.cantidad_fisica = fis === null ? '' : String(fis)
    if (a.precio !== b.precio) item.precio = pre === null ? '' : String(pre)
    if (a.obs !== b.obs) item.observacion = a.obs
    startTransition(async () => {
      const r = await guardarConteo(conteo, [item])
      if (r?.error) { setEstado('error'); setError(r.error); return }
      setGuardado((g) => ({ ...g, [id]: a }))
      setEstado('ok')
    })
  }

  const calc = useMemo(() => filas.map((f) => {
    const d = datos[f.id], fis = num(d.fisica), pre = num(d.precio) ?? 0
    const dif = fis === null || Number.isNaN(fis) ? null : fis - Number(f.stock)
    return { f, d, dif, descuento: dif !== null && dif < 0 ? -dif * pre : 0, sobrante: dif !== null && dif > 0 ? dif * pre : 0 }
  }), [filas, datos])
  const contados = calc.filter((c) => c.dif !== null).length
  const totalDescuento = calc.reduce((s, c) => s + c.descuento, 0)
  const totalSobrante = calc.reduce((s, c) => s + c.sobrante, 0)
  const q = busca.trim().toLowerCase()
  const visibles = q ? calc.filter((c) => c.f.producto.toLowerCase().includes(q) || String(c.f.codigo ?? '').includes(q)) : calc

  const celda = 'border border-line px-1.5 py-1 print:border-ink-900/50'
  const input = 'w-full rounded border border-line bg-white px-1.5 py-1 text-right tabular focus:border-brand-600 focus:outline-none print:hidden'
  return (
    <div>
      <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3">
        <label className="relative min-w-64 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar producto o código" className="field pl-8" />
        </label>
        {editable && (
          <span className={cn('flex items-center gap-1.5 text-xs', estado === 'error' ? 'text-brand-700' : 'text-muted')}>
            {guardando ? <><LoaderCircle className="size-3.5 animate-spin" /> Guardando…</>
              : estado === 'error' ? error : estado === 'ok' ? <><Check className="size-3.5 text-leaf-600" /> Guardado</> : null}
          </span>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead><tr className="bg-canvas">
            {['N°', 'Cód.', 'Producto', 'Unidad', 'Precio', 'Stock del sistema', 'Cantidad física', 'Diferencia', 'Descuento', 'Observación'].map((h) => (
              <th key={h} className={cn(celda, 'font-semibold', ['Producto', 'Unidad', 'Observación', 'N°', 'Cód.'].includes(h) ? 'text-left' : 'text-right')}>{h}</th>
            ))}
          </tr></thead>
          <tbody>
            {visibles.map((c, i) => {
              // encabezado de zona · categoría cuando cambia respecto de la fila anterior
              const cabecera = i === 0 || visibles[i - 1].f.grupo !== c.f.grupo ? c.f.grupo : null
              return [
                cabecera && <tr key={`g-${cabecera}-${i}`}><td colSpan={10} className={cn(celda, 'bg-canvas/60 text-[10px] font-bold uppercase')}>{cabecera}</td></tr>,
                <tr key={c.f.id} className={cn(c.dif !== null && c.dif < 0 && 'bg-brand-50/60', c.dif !== null && c.dif > 0 && 'bg-leaf-50/60')}>
                  <td className={cn(celda, 'w-8 tabular')}>{calc.indexOf(c) + 1}</td>
                  <td className={cn(celda, 'w-10 font-mono tabular')}>{c.f.codigo ?? '—'}</td>
                  <td className={celda}>{c.f.producto}</td>
                  <td className={cn(celda, 'w-12')}>{c.f.unidad}</td>
                  <td className={cn(celda, 'w-24 text-right tabular')}>
                    {editable
                      ? <input inputMode="decimal" value={c.d.precio} onChange={(e) => cambiar(c.f.id, 'precio', e.target.value)} onBlur={() => guardar(c.f.id)} aria-label={`Precio de ${c.f.producto}`} className={input} />
                      : null}
                    <span className={editable ? 'hidden print:inline' : ''}>{fmtSoles(num(c.d.precio) ?? 0)}</span>
                  </td>
                  <td className={cn(celda, 'w-20 text-right font-semibold tabular')}>{fmtQty(c.f.stock)}</td>
                  <td className={cn(celda, 'w-24 text-right tabular')}>
                    {editable
                      ? <input inputMode="decimal" value={c.d.fisica} onChange={(e) => cambiar(c.f.id, 'fisica', e.target.value)} onBlur={() => guardar(c.f.id)} aria-label={`Cantidad física de ${c.f.producto}`} className={input} />
                      : null}
                    <span className={editable ? 'hidden print:inline' : ''}>{c.d.fisica === '' ? '' : fmtQty(num(c.d.fisica) ?? 0)}</span>
                  </td>
                  <td className={cn(celda, 'w-20 text-right font-semibold tabular', c.dif !== null && c.dif < 0 && 'text-brand-700', c.dif !== null && c.dif > 0 && 'text-leaf-700')}>
                    {c.dif === null ? '' : `${c.dif > 0 ? '+' : ''}${fmtQty(c.dif)}`}</td>
                  <td className={cn(celda, 'w-24 text-right font-semibold tabular')}>{c.descuento ? fmtSoles(c.descuento) : ''}</td>
                  <td className={cn(celda, 'min-w-40')}>
                    {editable
                      ? <input value={c.d.obs} onChange={(e) => cambiar(c.f.id, 'obs', e.target.value)} onBlur={() => guardar(c.f.id)} aria-label={`Observación de ${c.f.producto}`} className={cn(input, 'text-left')} />
                      : null}
                    <span className={editable ? 'hidden print:inline' : ''}>{c.d.obs}</span>
                  </td>
                </tr>,
              ]
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={8} className={cn(celda, 'text-right font-bold')}>Total a descontar · {responsable}</td>
              <td className={cn(celda, 'text-right text-sm font-bold tabular text-brand-700')}>{fmtSoles(totalDescuento)}</td>
              <td className={celda} />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-muted">
        Contados {contados} de {filas.length}{totalSobrante > 0 && <> · Sobrantes {fmtSoles(totalSobrante)} (no restan del descuento)</>}
      </p>
    </div>
  )
}
