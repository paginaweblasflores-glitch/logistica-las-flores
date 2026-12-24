import { fmtDate, fmtInt, fmtPct, fmtQty, fmtSoles, MESES_CORTO } from '@/lib/format'
import type { RangoReporte } from '@/lib/periodo'
import type { ColorStat } from '@/components/ui'

/**
 * El reporte de Logística y del almacén: UN solo modelo (frases, cifras y bloques) que usan la pantalla, el PDF y el Excel,
 * así los tres dicen exactamente lo mismo. Las cifras las calcula la base (fn_reporte, migración 153); aquí solo se ordenan.
 */
export type Formato = 'texto' | 'soles' | 'num' | 'cant' | 'pct' | 'fecha' | 'solesSigno' | 'pctSigno'
export type Columna = {
  k: string; t: string; f?: Formato
  /** entra en la fila «Total» */
  suma?: boolean
  /** ancho relativo en el PDF */
  w?: number
}
export type Valor = string | number | null
export type Fila = Record<string, Valor>
export type Bloque = {
  id: string; titulo: string
  /** qué cuenta (solo cuando hace falta para entender la cifra) */
  nota?: string
  cols: Columna[]; filas: Fila[]
  /** barras horizontales antes de la tabla (las primeras) */
  barras?: { nombre: string; valor: number; parte: number }[]
  /** gráfico de columnas: una o dos series */
  serie?: { nombres: string[]; f: 'soles' | 'cant'; puntos: { x: string; v: number[] }[]; /** debajo va también la tabla */ conTabla?: boolean }
  /** en el PDF van todas las filas */
  completo?: boolean
  /** «Ver detalle»: el módulo donde está todo */
  ver?: { href: string; label: string }
  /** ocupa media pantalla */
  medio?: boolean
  /** en la pantalla no se repite la tabla (las barras ya lo dicen todo) */
  soloBarras?: boolean
}
export type Tarjeta = { titulo: string; valor: string; nota: string; color?: ColorStat; tone?: 'warn' }
export type Reporte = { titulo: string; negocio: string; codigo: string; rango: RangoReporte; resumen: string[]; tarjetas: Tarjeta[]; bloques: Bloque[] }

type Cifra = { total: number; lineas: number; sin_costo: number }
/** Lo que devuelve fn_reporte */
export type DatosReporte = {
  inicio: string | null
  compras: { total: number; compras: number; lineas: number; proveedores: number; productos: number; sin_precio: number }
  compras_ant: number; consumo: Cifra; consumo_ant: number; perdida: Cifra; perdida_ant: number
  stock: { valor: number; productos: number; sin_costo: number }
  por_almacen: { almacen: string; negocio: string; compras: number; consumo: number; perdida: number; stock: number }[]
  serie: { dia: string; compras: number; consumo: number }[]
  categorias: { nombre: string; total: number }[]
  proveedores: { nombre: string; compras: number; productos: number; ultima: string; total: number }[]
  productos: { nombre: string; unidad: string; veces: number; cantidad: number; total: number }[]
  precios: { nombre: string; negocio: string; unidad: string; antes: number; ahora: number; variacion: number; efecto: number }[]
  areas: { nombre: string; salidas: number; productos: number; sin_costo: number; total: number }[]
  consumidos: { nombre: string; area: string; unidad: string; veces: number; cantidad: number; total: number }[]
  tipos: { nombre: string; signo: number; registros: number; lineas: number; total: number }[]
  perdidas: { dia: string; tipo: string; nombre: string; motivo: string; cantidad: number; unidad: string; total: number }[]
  por_acabarse: { nombre: string; almacen: string; unidad: string; stock: number; por_dia: number; dias: number }[]
  sin_movimiento: { nombre: string; almacen: string; unidad: string; cantidad: number; valor: number; salida: string | null }[]
  por_vencer: { nombre: string; almacen: string; cantidad: number; vence: string; dias: number; valor: number }[]
  requerimientos: { nombre: string; negocio: string; total: number; atendidos: number; rechazados: number; pendientes: number }[]
  corregir: { problema: string; nombre: string; almacen: string; veces: number }[]
}

export function fmtValor(v: Valor | undefined, f: Formato = 'texto'): string {
  if (v === null || v === undefined || v === '') return '—'
  switch (f) {
    case 'soles': return fmtSoles(v)
    case 'solesSigno': return `${Number(v) > 0 ? '+' : ''}${fmtSoles(v)}`
    case 'num': return fmtInt(v)
    case 'cant': return fmtQty(v)
    case 'pct': return fmtPct(v)
    case 'pctSigno': return `${Number(v) > 0 ? '+' : ''}${fmtPct(v)}`
    case 'fecha': return /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? fmtDate(String(v)) : String(v)   // «Total» en la columna de fecha
    default: return String(v)
  }
}
export const aLaDerecha = (c: Columna) => !!c.f && !['texto', 'fecha'].includes(c.f)

/** Fila «Total» de un bloque (null si no suma nada). */
export function filaTotal(b: Pick<Bloque, 'cols' | 'filas'>, titulo = 'Total'): Fila | null {
  if (!b.filas.length || !b.cols.some((c) => c.suma)) return null
  return Object.fromEntries(b.cols.map((c, i) => [c.k, i === 0 ? titulo : c.suma ? +b.filas.reduce((s, x) => s + Number(x[c.k] ?? 0), 0).toFixed(4) : '']))
}

const parte = (v: number, total: number) => (total > 0 ? v / total : 0)
const conParte = <T extends { total: number }>(xs: T[], total: number) => xs.map((x) => ({ ...x, parte: parte(x.total, total) }))
const plural = (n: number, uno: string, varios: string) => `${fmtInt(n)} ${n === 1 ? uno : varios}`
const S = (k: string, t: string, w = 1.5): Columna => ({ k, t, f: 'soles', suma: true, w })
/** hasta cuántas barras se leen bien; si hay más: las 10 mayores y la tabla completa */
const BARRAS = 20
const PARTE: Columna = { k: 'parte', t: '% del total', f: 'pct', suma: true, w: 1.1 }

/** Los puntos del gráfico: todos los días (o meses) del periodo, también los que no tuvieron nada. */
function serieCompleta(d: DatosReporte, r: RangoReporte) {
  const largo = r.agrupar === 'mes' ? 7 : 10
  const suma = new Map<string, { compras: number; consumo: number }>()
  for (const p of d.serie) {
    const k = p.dia.slice(0, largo), v = suma.get(k) ?? { compras: 0, consumo: 0 }
    suma.set(k, { compras: v.compras + p.compras, consumo: v.consumo + p.consumo })
  }
  const puntos: { x: string; compras: number; consumo: number }[] = []
  const f = new Date(`${r.agrupar === 'mes' ? `${r.desde.slice(0, 7)}-01` : r.desde}T00:00:00Z`)
  for (let i = 0; i < 400 && f.toISOString().slice(0, 10) <= r.hasta; i++) {
    const k = f.toISOString().slice(0, largo), mes = MESES_CORTO[f.getUTCMonth()].toLowerCase()
    const v = suma.get(k) ?? { compras: 0, consumo: 0 }
    puntos.push({ x: r.agrupar === 'mes' ? `${mes} ${k.slice(2, 4)}` : `${f.getUTCDate()} ${mes}`, compras: +v.compras.toFixed(2), consumo: +v.consumo.toFixed(2) })
    if (r.agrupar === 'mes') f.setUTCMonth(f.getUTCMonth() + 1)
    else f.setUTCDate(f.getUTCDate() + 1)
  }
  return puntos
}

export function construirReporte(d: DatosReporte, rango: RangoReporte, op: {
  panel: 'logistica' | 'almacen'; negocio: string; codigo: string
  /** compras de verduras conformes y con todos sus precios (aparte del almacén) */
  verduras?: { compras: number; total: number } | null
}): Reporte {
  const jefa = op.panel === 'logistica'
  // solo se compara si el sistema ya registraba salidas desde el inicio del periodo anterior
  const comparable = !!d.inicio && d.inicio <= rango.desdeAnt
  const contra = (hoy: number, antes: number) => !comparable ? 'Sin un periodo completo para comparar'
    : antes <= 0 ? 'Sin registros en el periodo anterior'
    : `${hoy >= antes ? '+' : ''}${fmtPct((hoy - antes) / antes)} vs. el periodo anterior (${fmtSoles(antes)})`

  const { compras, consumo, perdida, stock } = d
  const productos = conParte(d.productos, compras.total)
  const claves = productos.reduce((a, p) => (a.suma < 0.8 ? { n: a.n + 1, suma: a.suma + p.parte } : a), { n: 0, suma: 0 }).n
  const subio = d.precios.filter((p) => p.efecto > 0), bajo = d.precios.filter((p) => p.efecto < 0)
  const vencidos = d.por_vencer.filter((v) => v.dias < 0)
  const agotados = d.por_acabarse.filter((p) => p.stock <= 0).length, porAcabar = d.por_acabarse.length - agotados
  const variosNegocios = new Set(d.por_almacen.map((a) => a.negocio)).size > 1

  const resumen: string[] = []
  resumen.push(compras.lineas ? `Se compró ${fmtSoles(compras.total)} en ${plural(compras.compras, 'compra', 'compras')} de ${plural(compras.productos, 'producto', 'productos')}.` : 'No llegaron compras en este periodo.')
  if (comparable && d.compras_ant > 0) resumen.push(`En ${rango.comparado} se compró ${fmtSoles(d.compras_ant)}: ${compras.total >= d.compras_ant ? 'un aumento' : 'una disminución'} de ${fmtPct(Math.abs(compras.total - d.compras_ant) / d.compras_ant)}.`)
  // «Sin área» y «Sin categoría» son datos que faltan: no pueden ser «el que más»
  const cat = d.categorias.find((c) => c.nombre !== 'Sin categoría' && c.total > 0), area = d.areas.find((a) => a.nombre !== 'Sin área' && a.total > 0)
  if (cat) resumen.push(`En lo que más se gastó fue «${cat.nombre}»: ${fmtSoles(cat.total)} (${fmtPct(parte(cat.total, compras.total))}).${productos.length > 5 ? ` ${plural(claves, 'producto concentra', 'productos concentran')} el 80% del gasto.` : ''}`)
  if (area) resumen.push(`El área que más consumió fue ${area.nombre}: ${fmtSoles(area.total)} (${fmtPct(parte(area.total, consumo.total))} del consumo).`)
  if (jefa && subio.length) resumen.push(`El alza que más pesó fue la de ${subio[0].nombre}: de ${fmtSoles(subio[0].antes)} a ${fmtSoles(subio[0].ahora)}, ${fmtSoles(subio[0].efecto)} más en el periodo.`)
  if (perdida.lineas) resumen.push(`Por mermas y faltantes se perdió ${fmtSoles(perdida.total)} en ${plural(perdida.lineas, 'registro', 'registros')}.`)
  if (d.por_acabarse.length) resumen.push(`Hoy ${[porAcabar && `${plural(porAcabar, 'producto alcanza', 'productos alcanzan')} para 7 días o menos`, agotados && `${plural(agotados, 'producto que se usa está agotado', 'productos que se usan están agotados')}`].filter(Boolean).join(' y ')}.`)
  if (vencidos.length) resumen.push(`Hay ${plural(vencidos.length, 'lote vencido', 'lotes vencidos')} con stock.`)
  if (op.verduras?.compras) resumen.push(`Aparte del almacén, en verduras se gastó ${fmtSoles(op.verduras.total)} en ${plural(op.verduras.compras, 'compra conforme', 'compras conformes')}.`)
  const faltan = [compras.sin_precio && `${fmtInt(compras.sin_precio)} de ${fmtInt(compras.lineas)} productos comprados no tienen precio`, consumo.sin_costo && `${fmtInt(consumo.sin_costo)} de ${fmtInt(consumo.lineas)} salidas no tienen costo`].filter(Boolean)
  if (faltan.length) resumen.push(`Las cifras reales pueden ser mayores: ${faltan.join(' y ')}.`)

  const tarjetas: Tarjeta[] = [
    { titulo: 'Comprado', valor: fmtSoles(compras.total), nota: contra(compras.total, d.compras_ant), color: 'ingresos' },
    { titulo: 'Consumido por las áreas', valor: fmtSoles(consumo.total), nota: contra(consumo.total, d.consumo_ant), color: 'salidas' },
    { titulo: 'Mermas y faltantes', valor: fmtSoles(perdida.total), nota: contra(perdida.total, d.perdida_ant), tone: perdida.total > 0 ? 'warn' : undefined },
    { titulo: 'Stock de hoy', valor: fmtSoles(stock.valor), nota: `${plural(stock.productos, 'producto', 'productos')} con stock`, color: 'total' },
  ]

  const barras = (xs: { nombre: string; total: number }[], total: number) => xs.slice(0, xs.length > BARRAS ? 10 : BARRAS).map((x) => ({ nombre: x.nombre, valor: x.total, parte: parte(x.total, total) }))
  const almacenCol: Columna = { k: 'almacen', t: 'Almacén', w: 2 }
  const bloques: (Bloque | false)[] = [
    d.por_almacen.length > 1 && {
      id: 'almacenes', titulo: '¿Cuánto movió cada almacén?', ver: jefa ? { href: '/almacenes', label: 'Resumen de almacenes' } : undefined,
      cols: [{ k: 'almacen', t: 'Almacén', w: 3 }, S('compras', 'Comprado'), S('consumo', 'Consumido'), S('perdida', 'Mermas y faltantes'), S('stock', 'Stock de hoy')], filas: d.por_almacen,
    },
    { id: 'serie', titulo: `¿Cuándo se compró y se consumió?`, cols: [{ k: 'x', t: rango.agrupar === 'mes' ? 'Mes' : 'Día' }, S('compras', 'Comprado'), S('consumo', 'Consumido')], filas: serieCompleta(d, rango), serie: { nombres: ['Comprado', 'Consumido'], f: 'soles', puntos: serieCompleta(d, rango).map((p) => ({ x: p.x, v: [p.compras, p.consumo] })) } },
    { id: 'categorias', titulo: '¿En qué se gastó?', medio: true, soloBarras: d.categorias.length <= BARRAS, cols: [{ k: 'nombre', t: 'Categoría', w: 3 }, S('total', 'Total'), PARTE], filas: conParte(d.categorias, compras.total), barras: barras(d.categorias, compras.total) },
    { id: 'areas', titulo: '¿Qué área consumió más?', medio: true, ver: jefa ? { href: '/almacenes', label: 'Resumen de almacenes' } : { href: '/salidas', label: 'Salidas' }, cols: [{ k: 'nombre', t: 'Área', w: 2.4 }, { k: 'salidas', t: 'Salidas', f: 'num', suma: true }, { k: 'sin_costo', t: 'Sin costo', f: 'num', suma: true }, S('total', 'Total'), PARTE],
      filas: conParte(d.areas, consumo.total), barras: barras(d.areas, consumo.total), soloBarras: d.areas.length <= BARRAS },
    { id: 'proveedores', titulo: '¿A quién le compramos?', ver: jefa ? { href: '/proveedores', label: 'Proveedores' } : undefined,
      cols: [{ k: 'nombre', t: 'Proveedor', w: 3.4 }, { k: 'compras', t: 'Compras', f: 'num' }, { k: 'productos', t: 'Productos', f: 'num' }, { k: 'ultima', t: 'Última compra', f: 'fecha', w: 1.3 }, S('total', 'Total'), PARTE], filas: conParte(d.proveedores, compras.total) },
    { id: 'productos', titulo: '¿Qué productos costaron más?', cols: [{ k: 'nombre', t: 'Producto', w: 3.4 }, { k: 'veces', t: 'Veces', f: 'num' }, { k: 'cantidad', t: 'Cantidad', f: 'cant' }, { k: 'unidad', t: 'Unidad' }, S('total', 'Total'), PARTE], filas: productos },
    jefa && { id: 'precios', titulo: '¿Qué cambió de precio?', nota: `Contra el precio de antes del periodo o, si no había, el de su primera compra. «Efecto» es lo que se pagó de más o de menos.${bajo.length ? ` ${plural(subio.length, 'producto costó', 'productos costaron')} más y ${fmtInt(bajo.length)} menos.` : ''}`,
      ver: { href: '/precios', label: 'Trazabilidad de precios' },
      cols: [{ k: 'nombre', t: 'Producto', w: 3 }, ...(variosNegocios ? [{ k: 'negocio', t: 'Negocio', w: 2 }] : []), { k: 'unidad', t: 'Unidad' }, { k: 'antes', t: 'Antes', f: 'soles', w: 1.2 }, { k: 'ahora', t: 'Ahora', f: 'soles', w: 1.2 }, { k: 'variacion', t: 'Cambio', f: 'pctSigno', w: 1.2 }, { k: 'efecto', t: 'Efecto', f: 'solesSigno', suma: true, w: 1.4 }],
      filas: [...d.precios].sort((a, b) => Math.abs(b.efecto) - Math.abs(a.efecto)) },
    { id: 'consumidos', titulo: '¿Qué productos pidió cada área?', cols: [{ k: 'nombre', t: 'Producto', w: 3 }, { k: 'area', t: 'Área', w: 2 }, { k: 'veces', t: 'Veces', f: 'num' }, { k: 'cantidad', t: 'Cantidad', f: 'cant' }, { k: 'unidad', t: 'Unidad' }, S('total', 'Total')], filas: d.consumidos },
    { id: 'perdidas', titulo: '¿Qué se perdió y por qué?', nota: 'Mermas y ajustes por faltante.', cols: [{ k: 'dia', t: 'Fecha', f: 'fecha', w: 1.2 }, { k: 'nombre', t: 'Producto', w: 2.8 }, { k: 'tipo', t: 'Tipo', w: 2 }, { k: 'motivo', t: 'Motivo', w: 2 }, { k: 'cantidad', t: 'Cantidad', f: 'cant' }, { k: 'unidad', t: 'Unidad' }, S('total', 'Total', 1.3)], filas: d.perdidas },
    d.por_acabarse.length > 0 && { id: 'acabarse', titulo: '¿Qué se va a acabar pronto?', nota: 'Productos que alcanzan para 7 días o menos, según lo que salió en los últimos 30 días.',
      cols: [{ k: 'nombre', t: 'Producto', w: 3 }, almacenCol, { k: 'stock', t: 'Stock', f: 'cant' }, { k: 'unidad', t: 'Unidad' }, { k: 'por_dia', t: 'Sale por día', f: 'cant', w: 1.2 }, { k: 'dias', t: 'Alcanza (días)', f: 'num', w: 1.3 }], filas: d.por_acabarse },
    d.sin_movimiento.length > 0 && { id: 'quietos', titulo: '¿Qué está guardado sin usarse?', nota: 'Con stock y sin ninguna salida en los últimos 30 días.',
      cols: [{ k: 'nombre', t: 'Producto', w: 3 }, almacenCol, { k: 'cantidad', t: 'Stock', f: 'cant' }, { k: 'unidad', t: 'Unidad' }, { k: 'salida', t: 'Última salida', f: 'fecha', w: 1.3 }, S('valor', 'Valor')], filas: d.sin_movimiento },
    d.por_vencer.length > 0 && { id: 'vencer', titulo: '¿Qué está vencido o por vencer?', nota: 'Vence en 30 días o menos.', ver: jefa ? undefined : { href: '/inventario/lotes', label: 'Vencimientos' },
      cols: [{ k: 'nombre', t: 'Producto', w: 3 }, almacenCol, { k: 'cantidad', t: 'Cantidad', f: 'cant' }, { k: 'vence', t: 'Vence', f: 'fecha', w: 1.2 }, { k: 'dias', t: 'Días', f: 'num' }, S('valor', 'Valor')], filas: d.por_vencer },
    jefa && d.requerimientos.length > 0 && { id: 'requerimientos', titulo: '¿Quién hizo requerimientos?', medio: true, ver: { href: '/requerimientos', label: 'Requerimientos' },
      cols: [{ k: 'nombre', t: 'Área', w: 2.4 }, ...(variosNegocios ? [{ k: 'negocio', t: 'Negocio', w: 2 }] : []), { k: 'total', t: 'Pedidos', f: 'num', suma: true }, { k: 'pendientes', t: 'Pendientes', f: 'num', suma: true }, { k: 'atendidos', t: 'Atendidos', f: 'num', suma: true }, { k: 'rechazados', t: 'Rechazados', f: 'num', suma: true }], filas: d.requerimientos },
    d.tipos.length > 0 && { id: 'tipos', titulo: '¿Qué se registró en el almacén?', medio: true, cols: [{ k: 'nombre', t: 'Tipo', w: 3 }, { k: 'registros', t: 'Registros', f: 'num', suma: true }, { k: 'lineas', t: 'Productos', f: 'num', suma: true }, { k: 'total', t: 'Valor', f: 'soles', w: 1.4 }], filas: d.tipos.map(({ nombre, registros, lineas, total }) => ({ nombre, registros, lineas, total })) },
    d.corregir.length > 0 && { id: 'corregir', titulo: '¿Qué falta completar?', nota: 'Mientras falte, los totales salen menores a lo real.',
      cols: [{ k: 'nombre', t: 'Producto', w: 3 }, almacenCol, { k: 'problema', t: 'Falta', w: 2 }, { k: 'veces', t: 'Veces', f: 'num', suma: true }], filas: d.corregir },
  ]
  return { titulo: jefa ? 'Reporte de logística' : 'Reporte del almacén', negocio: op.negocio, codigo: op.codigo, rango, resumen, tarjetas, bloques: bloques.filter((b): b is Bloque => !!b) }
}

/* ── La lista detallada (fn_reporte_detalle) ── */
export type TipoDetalle = 'compras' | 'salidas'
export type FiltroDetalle = { local: string | null; almacen: string | null; desde: string; hasta: string }
export type Detalle = { total: number; filas: Fila[] }
export const TITULO_DETALLE: Record<TipoDetalle, string> = { compras: 'Lista detallada de compras', salidas: 'Lista detallada de salidas a las áreas' }
export const colsDetalle = (t: TipoDetalle): Columna[] => [
  { k: 'dia', t: 'Fecha', f: 'fecha', w: 1.3 }, { k: 'numero', t: 'N°', w: 1.6 }, { k: 'producto', t: 'Producto', w: 3 }, { k: 'quien', t: t === 'compras' ? 'Proveedor' : 'Área', w: 2.2 },
  { k: 'cantidad', t: 'Cantidad', f: 'cant' }, { k: 'unidad', t: 'Unidad' }, { k: 'precio', t: t === 'compras' ? 'Precio' : 'Costo', f: 'soles', w: 1.2 }, { k: 'total', t: 'Total', f: 'soles', suma: true, w: 1.3 },
]
