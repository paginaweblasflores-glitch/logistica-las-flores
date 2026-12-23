'use client'

import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { CABEZA, CELDA, MarcoHoja, MesHoja, NUMERO_FILA } from '@/components/hoja'
import { APAGADO } from '@/components/submit-button'
import { btnClass } from '@/components/ui'
import { fmtQty, MESES } from '@/lib/format'
import { diasDelMes, red2, saldosDelDia, type DatosVentas } from '@/lib/produccion'
import { cn } from '@/lib/utils'
import { guardarVenta } from '../actions'

const SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
/** un poco más bajas: los 13 productos y el total caben en una laptop */
const FILA = '!h-[30px]'
const num = (x?: string) => Number((x ?? '').replace(',', '.')) || 0
type Escrito = Record<string, [string, string]>

/** Las dos hojitas del día. Lo que se escribe aquí sale solo del kardex de cada carne. */
export function HojaVenta({ datos: d, mes, inicial, hoy, ayer }: { datos: DatosVentas; mes: string; inicial: string; hoy: string; ayer: string }) {
  const [dia, setDia] = useState(inicial)
  const guardado = (f: string): Escrito => Object.fromEntries(d.platos.map((p) => { const x = d.dias[f]?.[p.id]; return [p.id, [x?.[0] ? String(x[0]) : '', x?.[1] ? String(x[1]) : '']] }))
  const [escrito, setEscrito] = useState<Escrito | null>(null)      // null: sin cambios
  const [ocupado, setOcupado] = useState(false)
  const tabla = useRef<HTMLTableElement>(null)
  const v = escrito ?? guardado(dia)
  const lineasDe = (e: Escrito) => d.platos.map((p) => ({ plato_id: p.id, hoja1: num(e[p.id]?.[0]), hoja2: num(e[p.id]?.[1]) }))
  const hoja = Object.fromEntries(lineasDe(v).map((l) => [l.plato_id, [l.hoja1, l.hoja2] as [number, number]]))
  const cambio = !!escrito && (!d.dias[dia] || JSON.stringify(lineasDe(escrito)) !== JSON.stringify(lineasDe(guardado(dia))))
  const saldos = saldosDelDia(d, dia, hoja)
  const total = (h: 0 | 1) => red2(d.platos.reduce((s, p) => s + num(v[p.id][h]), 0))
  const dias = diasDelMes(mes), llenos = Object.keys(d.dias).sort()
  const faltan = llenos.length ? dias.filter((f) => f > llenos[0] && f <= ayer && !d.dias[f]) : []
  const [, m, n] = dia.split('-').map(Number)

  async function guardar() {
    if (!escrito || !cambio) return true
    setOcupado(true)
    try {
      const r = await guardarVenta(dia, lineasDe(escrito))
      if (r?.error) { toast.error(r.error); return false }
      setEscrito(null)
      toast.success(`Venta del ${n} de ${MESES[m - 1].toLowerCase()} guardada. El kardex ya está al día.`)
      return true
    } catch {
      toast.error('No se pudo guardar. Revise su conexión: lo escrito sigue en la hoja.')
      return false
    } finally {
      setOcupado(false)
    }
  }
  // al cambiar de día o de pantalla no se pierde lo escrito: se guarda
  const alSalir = useEffectEvent(() => { if (escrito && cambio && !ocupado) void guardarVenta(dia, lineasDe(escrito)) })
  useEffect(() => () => alSalir(), [])
  useEffect(() => {
    if (!cambio) return
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [cambio])

  const enfocar = (fila: number, h: number) => { const c = tabla.current?.querySelector<HTMLInputElement>(`[data-celda="${fila}-${h}"]`); c?.focus(); c?.select() }
  function teclado(e: KeyboardEvent, i: number, h: 0 | 1) {
    const ultimo = d.platos.length - 1
    if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); if (i < ultimo) enfocar(i + 1, h); else if (h === 0 && e.key === 'Enter') enfocar(0, 1) }
    if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); enfocar(i - 1, h) }
  }
  const poner = (id: string, h: 0 | 1, x: string) => setEscrito({ ...v, [id]: h === 0 ? [x, v[id][1]] : [v[id][0], x] })
  const cab = (t: string, der = true, fondo = 'bg-[#1a7f43] text-white') => <th className={cn(CABEZA, fondo, der ? 'text-right' : 'text-left')}>{t}</th>

  return (
    <MarcoHoja titulo="Venta del día" izquierda={<><MesHoja mes={mes} hoy={hoy} ruta="/produccion/venta" />
      <span className="text-[15px] font-semibold">{SEMANA[new Date(`${dia}T12:00:00Z`).getUTCDay()]} {n}</span></>}
      acciones={<>
        {cambio && <button type="button" className={btnClass('ghost')} disabled={ocupado} onClick={() => setEscrito(null)}>Cancelar</button>}
        <button type="button" disabled={!cambio || ocupado} onClick={guardar} className={cn(btnClass(), !cambio && !ocupado && APAGADO)}>{ocupado && <LoaderCircle className="size-4 animate-spin" />}Guardar</button>
      </>}
      pestanas={dias.map((f) => ({ id: f, nombre: String(Number(f.slice(8))), marca: !!d.dias[f], apagada: f > hoy, color: d.dias[f] ? '#1a7f43' : faltan.includes(f) ? '#c8102e' : '#c4c4c4', ayuda: faltan.includes(f) ? 'Falta llenar' : undefined }))}
      activa={dia} onPestana={async (f) => { if (f !== dia && !ocupado && await guardar()) { setEscrito(null); setDia(f) } }}
      estado={<><span>{cambio ? 'Cambios sin guardar' : d.dias[dia] ? 'Guardado' : 'Todavía sin llenar'}</span>{faltan.length > 0 && <span className="ml-auto text-[#c00000]">Falta llenar: <b>{faltan.map((f) => Number(f.slice(8))).join(', ')}</b></span>}</>}>
      <div className="grid items-start gap-3 p-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <table ref={tabla} className="w-full table-fixed border-separate border-spacing-0 border-t border-l border-[#b5b5b5] text-[13.5px] uppercase">
          <colgroup><col className="w-10" /><col /><col className="w-20" /><col className="w-20" /><col className="w-20" /></colgroup>
          <thead><tr><th className={cn(CABEZA, 'bg-[#e0e0e0] text-[#555]')}>N.º</th>{cab('Producto', false)}{cab('Hoja 1')}{cab('Hoja 2')}{cab('Total')}</tr></thead>
          <tbody>
            {d.platos.map((p, i) => (
              <tr key={p.id} className="focus-within:bg-[#eaf5ee]">
                <td className={cn(NUMERO_FILA, FILA)}>{i + 1}</td><td className={cn(CELDA, FILA, 'font-semibold')}>{p.nombre}</td>
                {([0, 1] as const).map((h) => (
                  <td key={h} className={cn(CELDA, FILA, 'bg-[#fffdf3] !px-0 focus-within:bg-white focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-[#1a7f43]')}>
                    <input data-celda={`${i}-${h}`} aria-label={`${p.nombre}, hoja ${h + 1}`} type="text" inputMode="decimal" autoComplete="off" value={v[p.id][h]} disabled={ocupado}
                      onFocus={(e) => e.target.select()} onChange={(e) => poner(p.id, h, e.target.value.replace(/[^\d.,]/g, ''))} onKeyDown={(e) => teclado(e, i, h)}
                      className="block h-[29px] w-full bg-transparent px-2 text-right text-[15px] tabular outline-none" />
                  </td>
                ))}
                <td className={cn(CELDA, FILA, 'text-right font-bold tabular')}>{fmtQty(red2(hoja[p.id][0] + hoja[p.id][1]))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr className="bg-[#f0f0f0] font-bold"><td className={NUMERO_FILA} /><td className={CELDA}>Platos</td>
            {[total(0), total(1), red2(total(0) + total(1))].map((x, i) => <td key={i} className={cn(CELDA, 'text-right tabular')}>{fmtQty(x)}</td>)}</tr></tfoot>
        </table>
        <table className="w-full border-separate border-spacing-0 border-t border-l border-[#b5b5b5] text-[13.5px] uppercase">
          <thead><tr>{cab('Kardex', false, 'bg-ink-900 text-white')}{['Había', 'Ingresó', 'Vendido', 'Otras salidas', 'Queda'].map((t) => <th key={t} className={cn(CABEZA, 'bg-ink-900 text-right text-white')}>{t}</th>)}</tr></thead>
          <tbody>
            {saldos.map((s) => (
              <tr key={s.id}>
                <td className={cn(CELDA, 'font-semibold')}>{s.nombre}</td><td className={cn(CELDA, 'text-right tabular')}>{fmtQty(s.habia)}</td>
                <td className={cn(CELDA, 'text-right tabular')}>{s.ingreso ? `+${fmtQty(s.ingreso)}` : ''}</td><td className={cn(CELDA, 'text-right tabular')}>{s.vendido ? `−${fmtQty(s.vendido)}` : ''}</td>
                <td className={cn(CELDA, 'text-right tabular')}>{s.otras ? `−${fmtQty(s.otras)}` : ''}</td>
                <td className={cn(CELDA, 'bg-[#fbf7ea] text-right text-[15px] font-bold tabular', s.queda < 0 && 'text-[#c00000]')}>{fmtQty(s.queda)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </MarcoHoja>
  )
}
