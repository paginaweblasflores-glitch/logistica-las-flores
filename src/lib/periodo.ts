import { hoyLima, MESES } from '@/lib/format'

export type PeriodoKey = 'mes' | 'mes_anterior' | 'trimestre' | 'anio' | 'custom'

export const PERIODOS: { key: PeriodoKey; label: string }[] = [
  { key: 'mes', label: 'Este mes' },
  { key: 'mes_anterior', label: 'Mes anterior' },
  { key: 'trimestre', label: 'Últimos 3 meses' },
  { key: 'anio', label: 'Este año' },
]

const iso = (d: Date) => d.toISOString().slice(0, 10)

/** Resuelve el rango de fechas a partir de ?periodo=…&desde=…&hasta=… */
export function resolverPeriodo(params: { periodo?: string; desde?: string; hasta?: string }) {
  const hoy = hoyLima()
  const [y, m] = hoy.split('-').map(Number)
  const key = (params.desde && params.hasta ? 'custom' : params.periodo ?? 'mes') as PeriodoKey
  switch (key) {
    case 'custom':
      return { key, desde: params.desde!, hasta: params.hasta! }
    case 'mes_anterior':
      return { key, desde: iso(new Date(Date.UTC(y, m - 2, 1))), hasta: iso(new Date(Date.UTC(y, m - 1, 0))) }
    case 'trimestre':
      return { key, desde: iso(new Date(Date.UTC(y, m - 3, 1))), hasta: hoy }
    case 'anio':
      return { key, desde: `${y}-01-01`, hasta: hoy }
    default:
      return { key: 'mes' as PeriodoKey, desde: `${hoy.slice(0, 7)}-01`, hasta: hoy }
  }
}

/* ───────────── Periodo de Reportes: por mes, por año o entre fechas, siempre contra el periodo anterior ───────────── */
export type ModoReporte = 'mes' | 'anio' | 'rango'
export type RangoReporte = {
  modo: ModoReporte; anio: number; mes: number; desde: string; hasta: string; desdeAnt: string; hastaAnt: string
  /** «Diciembre 2026» */
  titulo: string
  /** «1 al 23 de diciembre de 2026 (mes en curso)» */
  detalle: string
  /** «los mismos días de noviembre (1 al 23 de noviembre de 2026)» */
  comparado: string
  agrupar: 'dia' | 'mes'
}

const fecha = (a: number, m: number, d: number) => iso(new Date(Date.UTC(a, m - 1, d)))
const partes = (f: string) => f.split('-').map(Number) as [number, number, number]
const esFecha = (f?: string): f is string => !!f && /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(f)) && fecha(...partes(f)) === f
const mesNombre = (m: number) => MESES[m - 1].toLowerCase()

/** «1 al 23 de diciembre de 2026» */
export function rangoLegible(desde: string, hasta: string) {
  const [a1, m1, d1] = partes(desde), [a2, m2, d2] = partes(hasta)
  if (desde === hasta) return `${d1} de ${mesNombre(m1)} de ${a1}`
  if (a1 === a2 && m1 === m2) return `${d1} al ${d2} de ${mesNombre(m1)} de ${a1}`
  return `${d1} de ${mesNombre(m1)}${a1 === a2 ? '' : ` de ${a1}`} al ${d2} de ${mesNombre(m2)} de ${a2}`
}

/** El periodo en curso se corta HOY y se compara con los mismos días del anterior: medio mes contra un mes completo siempre parecería menos. */
export function rangoReporte(params: { modo?: string; anio?: string; mes?: string; desde?: string; hasta?: string }, hoy = hoyLima()): RangoReporte {
  const [y, m, d] = partes(hoy)
  const nAnio = Number(params.anio), nMes = Number(params.mes)
  const anio = Number.isInteger(nAnio) && nAnio >= 2026 && nAnio <= y ? nAnio : y
  let mes = Number.isInteger(nMes) && nMes >= 1 && nMes <= 12 ? nMes : m
  if (anio === y && mes > m) mes = m   // un mes que todavía no empieza
  if (params.modo === 'rango' && esFecha(params.desde) && esFecha(params.hasta) && params.desde <= params.hasta) {
    const { desde } = params, hasta = params.hasta > hoy && desde <= hoy ? hoy : params.hasta
    const [a, b, c] = partes(desde)
    const dias = Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000) + 1
    const desdeAnt = fecha(a, b, c - dias), hastaAnt = fecha(a, b, c - 1)
    return { modo: 'rango', anio, mes, desde, hasta, desdeAnt, hastaAnt, titulo: rangoLegible(desde, hasta), detalle: rangoLegible(desde, hasta),
      comparado: dias === 1 ? `el día anterior (${rangoLegible(desdeAnt, hastaAnt)})` : `los ${dias} días anteriores (${rangoLegible(desdeAnt, hastaAnt)})`, agrupar: dias > 62 ? 'mes' : 'dia' }
  }
  if (params.modo === 'anio') {
    const curso = anio === y, desde = fecha(anio, 1, 1), hasta = curso ? hoy : fecha(anio, 12, 31)
    const desdeAnt = fecha(anio - 1, 1, 1), hastaAnt = curso ? fecha(anio - 1, m, Math.min(d, partes(fecha(anio - 1, m + 1, 0))[2])) : fecha(anio - 1, 12, 31)
    return { modo: 'anio', anio, mes, desde, hasta, desdeAnt, hastaAnt, titulo: `Año ${anio}`, detalle: `${rangoLegible(desde, hasta)}${curso ? ' (año en curso)' : ''}`,
      comparado: curso ? `los mismos días de ${anio - 1}` : `${anio - 1}`, agrupar: 'mes' }
  }
  const fin = fecha(anio, mes + 1, 0), curso = anio === y && mes === m && hoy < fin
  const desde = fecha(anio, mes, 1), hasta = curso ? hoy : fin
  const desdeAnt = fecha(anio, mes - 1, 1), finAnt = fecha(anio, mes, 0)
  const hastaAnt = curso ? fecha(anio, mes - 1, Math.min(d, partes(finAnt)[2])) : finAnt
  const [aAnt, mAnt] = partes(desdeAnt)
  return { modo: 'mes', anio, mes, desde, hasta, desdeAnt, hastaAnt, titulo: `${MESES[mes - 1]} ${anio}`, detalle: `${rangoLegible(desde, hasta)}${curso ? ' (mes en curso)' : ''}`,
    comparado: curso ? `los mismos días de ${mesNombre(mAnt)} (${rangoLegible(desdeAnt, hastaAnt)})` : `${mesNombre(mAnt)} de ${aAnt}`, agrupar: 'dia' }
}
