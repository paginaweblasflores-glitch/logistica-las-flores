'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useRouter } from 'next/navigation'
import { Check, ChevronLeft, ChevronRight, LoaderCircle, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import type { ActionResult } from '@/lib/actions'
import { CeldaLista } from '@/components/celda-lista'
import { FiltroColumna } from '@/components/filtro-columna'
import type { Hoja } from '@/components/report-export'
import { btnClass } from '@/components/ui'
import { fmtDate, fmtQty, MESES } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * Hoja de cálculo del sistema (el mismo aspecto del «Flujo de caja» de Finanzas): cabecera de color, N.º gris,
 * fila verde abajo para registrar, doble clic para corregir y pestañas al pie.
 */
export const CELDA = 'h-8 border-r border-b border-[#d4d4d4] px-2'
export const CABEZA = 'sticky top-0 z-10 h-9 border-r border-b border-[#b5b5b5] px-2 text-[12px] text-center font-bold whitespace-nowrap uppercase'
export const NUMERO_FILA = 'h-8 border-r border-b border-[#d4d4d4] bg-[#f0f0f0] px-1 text-center text-[11.5px] text-[#666]'

/* ── Marco: título, hoja con su propio desplazamiento, barra de estado y pestañas ── */
export type Pestana = { id: string; nombre: string; color?: string; marca?: boolean; apagada?: boolean; ayuda?: string }
export function MarcoHoja({ titulo, izquierda, acciones, children, estado, pestanas, activa, onPestana }: {
  titulo: string; izquierda?: ReactNode; acciones?: ReactNode; children: ReactNode; estado?: ReactNode
  pestanas: Pestana[]; activa: string; onPestana: (id: string) => void
}) {
  const tira = useRef<HTMLDivElement>(null)
  useEffect(() => { tira.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [activa])
  return (
    <section className="flex h-[calc(100dvh-7rem)] min-h-[430px] flex-col overflow-hidden rounded-lg border border-[#b5b5b5] bg-white shadow-sm lg:h-[calc(100dvh-3rem)]">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[#d4d4d4] px-3 py-2">
        <h1 className="text-lg font-bold">{titulo}</h1>
        {izquierda}
        {acciones && <div className="ml-auto flex flex-wrap items-center gap-2">{acciones}</div>}
      </header>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
      {estado && <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-[#d4d4d4] bg-[#f6f6f6] px-3 py-1.5 text-[13px] text-ink-700">{estado}</div>}
      <div ref={tira} role="tablist" aria-label="Hojas" className="flex shrink-0 overflow-x-auto border-t border-[#b5b5b5] bg-[#e6e6e6] [scrollbar-width:thin]">
        {pestanas.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={p.id === activa} disabled={p.apagada} title={p.ayuda} onClick={() => onPestana(p.id)}
            style={{ borderTopColor: p.color ?? '#1a7f43' }}
            className={cn('relative flex h-9 shrink-0 items-center justify-center border-t-[3px] border-r border-r-[#c4c4c4] text-[13px] whitespace-nowrap transition-colors', pestanas.length > 20 ? 'min-w-[33px] flex-1' : 'gap-1 px-3',
              p.id === activa ? 'bg-white font-bold text-ink-900' : 'text-ink-700 hover:bg-[#f3f3f3]', p.apagada && 'cursor-default text-[#a5a5a5] hover:bg-transparent')}>
            {p.nombre}{p.marca && <Check className="size-3 text-[#1a7f43]" strokeWidth={3.5} />}
          </button>
        ))}
      </div>
    </section>
  )
}

/** ‹ Diciembre 2026 › — cambia el mes en la dirección (?mes=2026-12). */
export function MesHoja({ mes, hoy, ruta }: { mes: string; hoy: string; ruta: string }) {
  const router = useRouter()
  const [y, m] = mes.split('-').map(Number)
  const mover = (d: number) => new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7)
  const ir = (x: string) => router.push(`${ruta}?mes=${x}`, { scroll: false })
  const boton = 'grid size-8 place-items-center rounded-md hover:bg-canvas disabled:opacity-30'
  return (
    <div className="flex items-center rounded-lg border border-line-strong">
      <button type="button" className={boton} aria-label="Mes anterior" disabled={mes <= '2025-01'} onClick={() => ir(mover(-1))}><ChevronLeft className="size-4" /></button>
      <span className="min-w-36 text-center text-sm font-bold">{MESES[m - 1]} {y}</span>
      <button type="button" className={boton} aria-label="Mes siguiente" disabled={mover(1) > hoy.slice(0, 7)} onClick={() => ir(mover(1))}><ChevronRight className="size-4" /></button>
    </div>
  )
}

/** Para el Excel: los nombres de las columnas en mayúscula, como en la hoja. */
export const enMayuscula = (hojas: Hoja[]): Hoja[] => hojas.map((h) => ({ ...h, filas: h.filas.map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k.toUpperCase(), v]))) }))

/* ── Tabla que se llena como en Excel ── */
export type Valores = Record<string, string>
export type ColHoja = {
  k: string; t: string; ancho: number; tipo: 'fecha' | 'lista' | 'numero' | 'texto' | 'calculo'
  opciones?: string[]; libre?: boolean
  /** ¿se puede escribir con lo que ya se eligió en la fila? */
  activa?: (v: Valores) => boolean
  /** filtro en el encabezado: por cada valor, o solo si la celda está llena o vacía */
  filtro?: 'valor' | 'lleno'
}
export type FilaHoja = { id: string; valores: Valores; ver?: Record<string, ReactNode>; /** por qué no se corrige aquí */ fija?: string; color?: string }

/* Filtros de Excel en los encabezados: por columna, los textos que se ven. */
export type FiltrosHoja = Record<string, Set<string>>
const texto = (c: ColHoja, f: FilaHoja) => {
  const v = f.valores[c.k]
  return !v ? '' : c.filtro === 'lleno' ? `Con ${c.t}`.toUpperCase() : c.tipo === 'fecha' ? fmtDate(v) : v
}
export const pasaFiltros = (cols: ColHoja[], f: FilaHoja, filtros: FiltrosHoja, salvo?: string) =>
  cols.every((c) => c.k === salvo || !filtros[c.k] || filtros[c.k].has(texto(c, f)))
const SIN_FILTROS: FiltrosHoja = {}
/** Los filtros de cada hoja (`clave`: qué hoja y qué mes): cada una recuerda los suyos. */
export function useFiltrosHoja(clave: string) {
  const [todos, setTodos] = useState<Record<string, FiltrosHoja>>({})
  return [todos[clave] ?? SIN_FILTROS, (f: FiltrosHoja) => setTodos((x) => ({ ...x, [clave]: f }))] as const
}
/** A la izquierda de la barra de estado: cuántas filas deja ver el filtro, o cómo se corrige. */
export function AvisoFilas({ filtros, onFiltros, ven, de }: { filtros: FiltrosHoja; onFiltros: (f: FiltrosHoja) => void; ven: number; de: number }) {
  if (!Object.keys(filtros).length) return <span>Para corregir una fila: doble clic</span>
  return <span className="flex items-center gap-3">Se ven {ven} de {de} filas <button type="button" onClick={() => onFiltros({})} className={btnClass('outline', 'sm')}>Quitar filtros</button></span>
}
/** Como en Excel: cada lista ofrece lo que queda con los filtros de las demás; las vacías, al final. */
function valoresDe(cols: ColHoja[], filas: FilaHoja[], filtros: FiltrosHoja, c: ColHoja) {
  const vistos = [...new Set(filas.filter((f) => pasaFiltros(cols, f, filtros, c.k)).map((f) => texto(c, f)))]
  // las fechas ya vienen en orden
  return vistos.sort((a, b) => Number(!a) - Number(!b) || (c.tipo === 'fecha' ? 0 : a.localeCompare(b, 'es')))
}

export function TablaHoja({ clave, cols, filas, inicio, color, vacia, conserva, calcular, guardar, hoy, seleccion, onSeleccion, filtros = {}, onFiltros }: {
  /** qué hoja es (cada una guarda aparte la fila que se está escribiendo) */
  clave: string
  cols: ColHoja[]; filas: FilaHoja[]
  /** primera fila fija («Saldo anterior») */
  inicio?: Record<string, ReactNode>
  color: { fondo: string; texto: string }
  vacia: Valores
  /** lo que se mantiene al registrar varias seguidas */
  conserva: string[]
  /** celdas calculadas mientras se escribe */
  calcular?: (v: Valores, id: string | null) => Record<string, ReactNode>
  guardar: (id: string | null, v: Valores) => Promise<ActionResult>
  hoy: string
  seleccion: string | null; onSeleccion: (id: string | null) => void
  /** los de las columnas con `filtro` */
  filtros?: FiltrosHoja; onFiltros?: (f: FiltrosHoja) => void
}) {
  const [nuevas, setNuevas] = useState<Record<string, Valores>>({})
  const [edicion, setEdicion] = useState<{ id: string; v: Valores } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [reciente, setReciente] = useState<string | null>(null)
  const nueva = nuevas[clave] ?? vacia
  const caja = useRef<HTMLDivElement>(null)
  // lo último escrito: al elegir de una lista con Enter, la celda siguiente se decide con el valor nuevo
  const ultimo = useRef<Valores>({})

  const conDatos = !!edicion || Object.values(nuevas).some((v) => cols.some((c) => !conserva.includes(c.k) && v[c.k]))
  useEffect(() => {
    if (!conDatos) return
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [conDatos])
  // como en Excel: se abre donde se sigue escribiendo
  useEffect(() => { const c = caja.current?.parentElement; if (c) c.scrollTop = c.scrollHeight }, [clave, filas.length])

  const hayFiltros = Object.keys(filtros).length > 0
  // el N.º es siempre el de la hoja completa; la fila que se está corrigiendo no se esconde
  const visibles = filas.map((f, i) => ({ f, n: i + 1 })).filter(({ f }) => f.id === edicion?.id || pasaFiltros(cols, f, filtros))
  function filtrar(k: string, marcados: Set<string> | null) {
    const otros = Object.fromEntries(Object.entries(filtros).filter(([x]) => x !== k))
    onFiltros?.(marcados ? { ...otros, [k]: marcados } : otros)
  }

  const seEscribe = (c: ColHoja, v: Valores) => c.tipo !== 'calculo' && (!c.activa || c.activa(v))
  const poner = (id: string | null, k: string, x: string) => {
    const v = { ...(id ? edicion!.v : nueva), ...(ultimo.current.__fila === (id ?? clave) ? ultimo.current : {}), [k]: x }
    ultimo.current = { ...v, __fila: id ?? clave }
    if (id) setEdicion({ id, v })
    else setNuevas((n) => ({ ...n, [clave]: v }))
  }
  // de inmediato (sin temporizador): quien escribe rápido no pierde la primera cifra de la celda siguiente
  const enfocar = (id: string | null, k: string) => {
    flushSync(() => {})
    const c = caja.current?.querySelector<HTMLInputElement>(`[data-celda="${id ?? 'nueva'}-${k}"] input`)
    c?.focus()
    if (c?.type === 'text') c.select()
  }

  async function registrar(id: string | null) {
    if (ocupado) return
    const base = id ? edicion!.v : nueva
    const v: Valores = { ...base, ...(ultimo.current.__fila === (id ?? clave) ? ultimo.current : {}) }
    delete v.__fila
    // lo escrito en una celda que ya no aplica (se cambió el concepto) no se envía
    for (const c of cols) if (!seEscribe(c, v)) v[c.k] = ''
    setOcupado(true)
    try {
      const r = await guardar(id, v)
      if (r?.error) { toast.error(r.error); return }
      if (!r) return   // no confirmó
      ultimo.current = {}
      setReciente(r.id ?? null); onSeleccion(r.id ?? null)
      if (id) setEdicion(null)
      else {
        if (hayFiltros) onFiltros?.({})   // que la fila recién registrada se vea
        setNuevas((n) => ({ ...n, [clave]: { ...vacia, ...Object.fromEntries(conserva.map((k) => [k, v[k] ?? ''])) } }))
        enfocar(null, cols.find((c) => c.tipo !== 'calculo' && c.tipo !== 'fecha')!.k)
      }
    } catch {
      toast.error('No se pudo guardar. Revise su conexión: lo escrito sigue en la fila.')
    } finally {
      setOcupado(false)
    }
  }
  function siguiente(id: string | null, k: string) {
    const v = ultimo.current.__fila === (id ?? clave) ? ultimo.current : id ? edicion!.v : nueva
    const resto = cols.slice(cols.findIndex((c) => c.k === k) + 1).find((c) => seEscribe(c, v))
    if (resto) enfocar(id, resto.k)
    else void registrar(id)
  }
  function corregir(f: FilaHoja) {
    if (f.fija) { toast.info(f.fija); return }
    ultimo.current = {}
    setEdicion({ id: f.id, v: f.valores }); onSeleccion(f.id)
    enfocar(f.id, cols.find((c) => c.tipo === 'numero' && seEscribe(c, f.valores) && f.valores[c.k])?.k ?? cols[0].k)
  }

  const celdas = (id: string | null, v: Valores) => {
    const calculos = calcular?.(v, id) ?? {}
    return cols.map((c) => {
      const comun = { 'aria-label': c.t, value: v[c.k] ?? '', className: cn('h-full w-full bg-transparent px-1.5 text-[13px] uppercase outline-none', c.tipo === 'numero' && 'text-right tabular'),
        onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); siguiente(id, c.k) } } }
      return (
        <td key={c.k} data-celda={`${id ?? 'nueva'}-${c.k}`} className={cn('h-9 border-r border-b border-[#a9cdb6] p-0 focus-within:bg-white focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-[#1a7f43]', id && 'border-[#e0c069]')}>
          {c.tipo === 'calculo' ? <span className="block px-2 text-right font-semibold tabular">{calculos[c.k]}</span>
            : !seEscribe(c, v) ? <span className="block h-full bg-black/[0.05]" />
              : c.tipo === 'lista' ? <CeldaLista id={`${id ?? 'nueva'}-${c.k}`} etiqueta={c.t} valor={v[c.k] ?? ''} opciones={c.opciones ?? []} libre={c.libre} className={comun.className}
                  alCambiar={(x) => poner(id, c.k, x)} alEnter={() => siguiente(id, c.k)} />
                : c.tipo === 'fecha' ? <input {...comun} type="date" max={hoy} onChange={(e) => poner(id, c.k, e.target.value)} />
                  : <input {...comun} type="text" autoComplete="off" inputMode={c.tipo === 'numero' ? 'decimal' : undefined}
                      onChange={(e) => poner(id, c.k, c.tipo === 'numero' ? e.target.value.replace(/[^\d.,]/g, '') : e.target.value)} />}
        </td>
      )
    })
  }

  return (
    <div ref={caja}>
      <table className="w-full table-fixed border-separate border-spacing-0 text-[13px]" style={{ minWidth: 112 + cols.reduce((s, c) => s + c.ancho, 0) }}>
        <colgroup><col style={{ width: 40 }} />{cols.map((c) => <col key={c.k} style={{ width: c.ancho }} />)}<col style={{ width: 72 }} /></colgroup>
        <thead>
          <tr>
            <th className={cn(CABEZA, 'bg-[#e0e0e0] text-[#555]')}>N.º</th>
            {cols.map((c) => <th key={c.k} style={{ background: color.fondo, color: color.texto }} className={cn(CABEZA, c.filtro && 'px-0')}>
              {c.filtro ? <FiltroColumna sobreColor titulo={c.t} valores={() => valoresDe(cols, filas, filtros, c)} marcados={filtros[c.k] ?? null} onChange={(m) => filtrar(c.k, m)} /> : c.t}</th>)}
            <th style={{ background: color.fondo }} className={CABEZA} />
          </tr>
        </thead>
        <tbody>
          {inicio && !hayFiltros && <tr className="bg-[#fbf7ea] font-semibold"><td className={NUMERO_FILA} />{cols.map((c) => <td key={c.k} className={cn(CELDA, (c.tipo === 'numero' || c.tipo === 'calculo') && 'text-right tabular')}>{inicio[c.k]}</td>)}<td className={CELDA} /></tr>}
          {visibles.map(({ f, n }) => edicion?.id === f.id ? (
            <tr key={f.id} className="bg-[#fff4d6]" onKeyDown={(e) => { if (e.key === 'Escape') setEdicion(null) }}>
              <td className={NUMERO_FILA}>{n}</td>{celdas(f.id, edicion.v)}
              <td className="border-b border-[#e0c069] px-1"><span className="flex justify-center gap-1">
                <button type="button" disabled={ocupado} onClick={() => registrar(f.id)} title="Guardar la corrección" aria-label="Guardar la corrección" className="grid size-7 place-items-center rounded bg-[#1a7f43] text-white disabled:opacity-60">{ocupado ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}</button>
                <button type="button" onClick={() => setEdicion(null)} title="Cancelar" aria-label="Cancelar" className="grid size-7 place-items-center rounded border border-line-strong bg-white"><X className="size-4" /></button>
              </span></td>
            </tr>
          ) : (
            <tr key={f.id} onClick={() => onSeleccion(f.id)} onDoubleClick={() => corregir(f)} aria-selected={seleccion === f.id} title={f.fija ?? 'Doble clic para corregir'}
              className={cn('cursor-default uppercase', seleccion === f.id ? 'bg-[#dfeaff]' : reciente === f.id ? 'bg-[#e3f6e8]' : 'hover:bg-[#f6f9ff]')} style={seleccion === f.id ? undefined : { background: reciente === f.id ? undefined : f.color }}>
              <td className={NUMERO_FILA}>{n}</td>
              {cols.map((c) => <td key={c.k} className={cn(CELDA, (c.tipo === 'numero' || c.tipo === 'calculo') && 'text-right tabular')}>
                {f.ver?.[c.k] ?? (!f.valores[c.k] ? '' : c.tipo === 'fecha' ? fmtDate(f.valores[c.k]) : c.tipo === 'numero' ? fmtQty(f.valores[c.k]) : f.valores[c.k])}</td>)}
              <td className={CELDA} />
            </tr>
          ))}
          {hayFiltros && !visibles.length && <tr><td colSpan={cols.length + 2} className="h-16 text-center text-muted">Ninguna fila con ese filtro</td></tr>}
        </tbody>
        <tfoot>
          <tr className="[&>td]:sticky [&>td]:bottom-0 [&>td]:border-t-2 [&>td]:border-t-[#1a7f43] [&>td]:bg-[#eaf5ee]">
            <td className={cn(NUMERO_FILA, 'text-[#1a7f43]')}><Plus className="mx-auto size-4" strokeWidth={3} /></td>
            {celdas(null, nueva)}
            <td className="border-b border-[#a9cdb6] px-1"><button type="button" disabled={ocupado} onClick={() => registrar(null)} className={cn(btnClass('primary', 'sm'), 'w-full !bg-[#1a7f43] !px-0 hover:!bg-[#14683a]')}>{ocupado && !edicion ? <LoaderCircle className="size-4 animate-spin" /> : 'Guardar'}</button></td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
