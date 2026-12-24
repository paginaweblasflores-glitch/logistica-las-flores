import { fmtDate, fmtInt, fmtPct, fmtQty, fmtSoles, MESES_CORTO } from '@/lib/format'
import type { RangoReporte } from '@/lib/periodo'
import { red2 } from '@/lib/produccion'
import type { Bloque, Columna, Fila, Reporte, Tarjeta } from '@/lib/reporte'

/** El reporte de Producción con el mismo modelo de los demás (pantalla, PDF y Excel). Las cifras las calcula la base (fn_prod_reporte, migración 154). */
type Carne = { nombre: string; porcion: string | null; inicial: number; ingreso: number; venta: number; otras: number; final: number; venta_ant: number; kilos: number; con_peso: number; hueso: number; grasa: number; merma: number }
type Compra = { cuaderno: 'papa' | 'carne'; nombre: string; unidad: string; sacos: number | null; cantidad: number; total: number; veces: number; sin_precio: number; precio: number | null }
export type DatosReporteProduccion = {
  carnes: Carne[]; conceptos: { nombre: string; porcion: string | null; concepto: string; cantidad: number; veces: number }[]
  salidas: { dia: string; nombre: string; concepto: string; cantidad: number; porcion: string | null; observacion: string }[]
  platos: { nombre: string; cantidad: number; antes: number }[]; por_dia: { dia: string; nombre: string; cantidad: number }[]; dias: number; sin_hoja: string[]
  proveedores: { nombre: string; producto: string; entregas: number; cantidad: number; ultima: string }[]
  conteos: { dia: string; nombre: string; contado: number; saldo: number; diferencia: number; observacion: string }[]
  compras: Compra[]; meses: { mes: string; nombre: string; cantidad: number }[]
}

const bonito = (t: string) => t.charAt(0) + t.slice(1).toLowerCase()
const cambio = (ahora: number, antes: number) => (antes > 0 ? (ahora - antes) / antes : null)
const Q = (k: string, t: string, w = 1.2, suma = false): Columna => ({ k, t, f: 'cant', w, suma })
const plural = (n: number, uno: string, varios: string) => `${fmtInt(n)} ${n === 1 ? uno : varios}`
const suma = <T,>(xs: T[], f: (x: T) => number) => red2(xs.reduce((s, x) => s + f(x), 0))
const cuadra = (dif: number) => Math.abs(dif) < 0.05

/** `antes`: las compras del periodo anterior */
export function reporteProduccion(d: DatosReporteProduccion, antes: Compra[], rango: RangoReporte): Reporte {
  const platos = suma(d.platos, (p) => p.cantidad), platosAnt = suma(d.platos, (p) => p.antes)
  // papa y carnes van cada una por su lado
  const gasto = (cual: Compra['cuaderno'], nombre: string) => {
    const suyas = d.compras.filter((c) => c.cuaderno === cual), total = suma(suyas, (c) => c.total), ant = suma(antes.filter((c) => c.cuaderno === cual), (c) => c.total), faltan = suyas.filter((c) => c.sin_precio > 0)
    const cantidad = cual === 'papa' ? `${fmtQty(suma(suyas, (c) => c.sacos ?? 0))} sacos, ` : ''
    return {
      frase: suyas.length > 0 && `${nombre}: llegaron ${cantidad}${fmtQty(suma(suyas.filter((c) => c.unidad === 'KG'), (c) => c.cantidad))} kilos${total > 0 ? ` por ${fmtSoles(total)}${ant > 0 ? ` (antes ${fmtSoles(ant)})` : ''}` : ''}.${faltan.length ? ` Falta el precio de ${faltan.map((c) => bonito(c.nombre)).join(', ')}${total > 0 ? ', así que el total es menor al real' : ''}.` : ''}`,
      tarjeta: { titulo: `Compra de ${nombre.toLowerCase()}`, valor: fmtSoles(total), nota: faltan.length ? `Falta el precio de ${plural(faltan.length, 'producto', 'productos')}` : ant > 0 ? `Antes: ${fmtSoles(ant)}` : 'Sin periodo anterior', color: 'ingresos' as const },
    }
  }
  const papa = gasto('papa', 'Papa'), carne = gasto('carne', 'Carnes')
  const mal = d.conteos.filter((c) => !cuadra(c.diferencia)), perdida = d.conceptos.filter((c) => c.concepto === 'Pérdida')
  const deConcepto = (carne: string, concepto: string) => d.conceptos.find((c) => c.nombre === carne && c.concepto === concepto)?.cantidad ?? 0
  const cuy = d.carnes[0], masVendidos = [...d.platos].filter((p) => p.cantidad > 0).sort((a, b) => b.cantidad - a.cantidad)
  const cambios = d.carnes.filter((c) => c.venta_ant > 0 && c.venta !== c.venta_ant).map((c) => ({ ...c, p: cambio(c.venta, c.venta_ant)! })).sort((a, b) => Math.abs(b.venta - b.venta_ant) - Math.abs(a.venta - a.venta_ant))
  const negativos = d.carnes.filter((c) => c.final < 0)
  const frase = (p: number) => `${p > 0 ? 'subió' : 'bajó'} ${fmtPct(Math.abs(p))}`

  const resumen = [
    d.dias ? `Se registró la venta de ${plural(d.dias, 'día', 'días')}: ${fmtQty(platos)} platos${platosAnt > 0 && platos !== platosAnt ? `; ${frase(cambio(platos, platosAnt)!)} frente a ${rango.comparado}` : ''}.` : 'No hay ninguna hojita de venta registrada en este periodo.',
    masVendidos.length > 0 && `Lo que más se vendió: ${masVendidos.slice(0, 3).map((p) => `${bonito(p.nombre)} (${fmtQty(p.cantidad)})`).join(', ')}.`,
    cambios.length > 0 && `Las carnes que más cambiaron: ${cambios.slice(0, 3).map((c) => `${bonito(c.nombre)} ${frase(c.p)} (de ${fmtQty(c.venta_ant)} a ${fmtQty(c.venta)})`).join('; ')}.`,
    perdida.length ? `Se perdió: ${perdida.map((c) => `${fmtQty(c.cantidad)} de ${bonito(c.nombre)}`).join(', ')}.` : 'No se registró ninguna pérdida.',
    d.conteos.length ? `Se hicieron ${plural(d.conteos.length, 'conteo', 'conteos')}: ${mal.length ? `${d.conteos.length - mal.length} cuadraron y ${mal.length} no (${mal.slice(0, 4).map((c) => `${bonito(c.nombre)} ${c.diferencia < 0 ? 'faltó' : 'sobró'} ${fmtQty(Math.abs(red2(c.diferencia)))}`).join(', ')})` : 'todos cuadraron con el kardex'}.`
      : 'No se registró ningún conteo: el saldo es el calculado, sin comprobar.',
    papa.frase,
    carne.frase,
    d.sin_hoja.length > 0 && `Falta llenar la venta de ${plural(d.sin_hoja.length, 'día', 'días')}: ${d.sin_hoja.slice(0, 10).map((f) => fmtDate(f).slice(0, 5)).join(', ')}${d.sin_hoja.length > 10 ? '…' : ''}.`,
    negativos.length > 0 && `Con saldo negativo (falta registrar un ingreso): ${negativos.map((c) => bonito(c.nombre)).join(', ')}.`,
  ].filter((f): f is string => !!f)

  const tarjetas: Tarjeta[] = [
    { titulo: 'Cuyes vendidos', color: 'salidas', valor: fmtQty(cuy?.venta ?? 0), nota: `Ingresaron ${fmtQty(cuy?.ingreso ?? 0)}, quedan ${fmtQty(cuy?.final ?? 0)}` },
    { titulo: 'Conteos que cuadraron', tone: mal.length ? 'warn' : undefined, valor: d.conteos.length ? `${d.conteos.length - mal.length} de ${d.conteos.length}` : '—', nota: d.conteos.length ? `Último: ${fmtDate(d.conteos.at(-1)!.dia)}` : 'Sin conteos' },
    papa.tarjeta,
    carne.tarjeta,
  ]

  const nombre: Columna = { k: 'nombre', t: 'Carne', w: 1.8 }
  const vsAntes = (n: string, ahora: number, antes: number): Fila => ({ nombre: n, ahora, antes, dif: red2(ahora - antes), p: cambio(ahora, antes) })
  // sin nada registrado antes no hay con qué comparar: solo la cantidad
  const hayAntes = platosAnt > 0 || d.carnes.some((c) => c.venta_ant > 0)
  const colsAntes: Columna[] = !hayAntes ? [Q('ahora', 'Cantidad', 1.3)] : [Q('ahora', 'Este periodo', 1.3), Q('antes', 'Periodo anterior', 1.5), Q('dif', 'Diferencia'), { k: 'p', t: 'Cambio', f: 'pctSigno', w: 1.1 }]
  const meses = [...new Set(d.meses.map((x) => x.mes))], dias = [...new Set(d.por_dia.map((x) => x.dia))]
  const pivote = (xs: { nombre: string; cantidad: number }[]) => Object.fromEntries(xs.map((x) => [x.nombre, x.cantidad]))
  const vendidas = d.carnes.filter((c) => c.venta > 0)
  const comprado = (c: 'papa' | 'carne', titulo: string): Bloque | false => {
    const filas = d.compras.filter((x) => x.cuaderno === c)
    return filas.length > 0 && { id: c === 'papa' ? 'papa' : 'carnes', titulo, medio: true, completo: true, filas: filas.map((x) => ({ nombre: x.nombre, sacos: x.sacos, cantidad: x.cantidad, unidad: x.unidad, precio: x.precio, total: x.total })),
      cols: [{ k: 'nombre', t: 'Producto', w: 2.6 }, ...(c === 'papa' ? [Q('sacos', 'Sacos', 1, true)] : []), Q('cantidad', c === 'papa' ? 'Kilos' : 'Cantidad', 1.2, c === 'papa'), ...(c === 'carne' ? [{ k: 'unidad', t: 'Unidad' }] : []), { k: 'precio', t: 'Precio', f: 'soles', w: 1.2 }, { k: 'total', t: 'Total', f: 'soles', suma: true, w: 1.5 }] }
  }

  const bloques: (Bloque | false)[] = [
    { id: 'kardex', titulo: '¿Cuánto había, ingresó, salió y queda de cada carne?', completo: true, nota: 'Había + ingresó - vendido - pérdida - otras salidas = queda.',
      cols: [nombre, { k: 'porcion', t: 'Se cuenta en', w: 1.4 }, Q('inicial', 'Había'), Q('ingreso', 'Ingresó'), Q('venta', 'Vendido'), Q('perdida', 'Pérdida'), Q('otras', 'Otras salidas', 1.4), Q('final', 'Queda')],
      filas: d.carnes.map((c) => { const p = deConcepto(c.nombre, 'Pérdida'); return { nombre: c.nombre, porcion: c.porcion, inicial: c.inicial, ingreso: c.ingreso, venta: c.venta, perdida: p, otras: red2(c.otras - p), final: c.final } }) },
    { id: 'ventas', titulo: hayAntes ? '¿Se vendió más o menos que antes?' : '¿Cuánto se vendió de cada carne?', completo: true, nota: hayAntes ? `Comparado con ${rango.comparado}.` : undefined, cols: [nombre, ...colsAntes], filas: d.carnes.map((c) => vsAntes(c.nombre, c.venta, c.venta_ant)),
      serie: { nombres: hayAntes ? ['Este periodo', 'Periodo anterior'] : ['Vendido'], f: 'cant', conTabla: true, puntos: d.carnes.map((c) => ({ x: bonito(c.nombre), v: hayAntes ? [c.venta, c.venta_ant] : [c.venta] })) } },
    { id: 'platos', titulo: '¿Cuántos platos se vendieron?', medio: true, completo: true, cols: [{ k: 'nombre', t: 'Plato', w: 2.2 }, ...colsAntes.map((c) => ({ ...c, suma: c.k !== 'p' }))], filas: d.platos.map((p) => vsAntes(p.nombre, p.cantidad, p.antes)) },
    { id: 'motivos', titulo: '¿Qué salió sin ser venta y por qué?', medio: true, cols: [nombre, { k: 'concepto', t: 'Motivo', w: 1.6 }, { k: 'veces', t: 'Veces', f: 'num' }, Q('cantidad', 'Cantidad')],
      filas: d.conceptos.filter((c) => c.concepto !== 'Venta').map(({ nombre: n, concepto, veces, cantidad }) => ({ nombre: n, concepto, veces, cantidad })) },
    { id: 'conteos', titulo: '¿El conteo cuadró con el kardex?', completo: true, cols: [{ k: 'dia', t: 'Fecha', f: 'fecha', w: 1.3 }, nombre, Q('contado', 'Contó'), Q('saldo', 'Decía el kardex', 1.4), Q('diferencia', 'Diferencia'), { k: 'resultado', t: 'Resultado', w: 1.2 }, { k: 'observacion', t: 'Observación', w: 2.2 }],
      filas: [...d.conteos].sort((a, b) => Number(cuadra(a.diferencia)) - Number(cuadra(b.diferencia))).map((c) => ({ dia: c.dia, nombre: c.nombre, contado: c.contado, saldo: c.saldo, diferencia: cuadra(c.diferencia) ? 0 : red2(c.diferencia), resultado: cuadra(c.diferencia) ? 'Cuadra' : c.diferencia < 0 ? 'Falta' : 'Sobra', observacion: c.observacion })) },
    d.carnes.some((c) => c.kilos > 0) && { id: 'rendimiento', titulo: '¿Cuánto rindió la carne que llegó?', completo: true, nota: 'Gramos por porción: los kilos que llegaron, sin hueso, grasa ni merma, entre las porciones que salieron.',
      cols: [nombre, Q('kilos', 'Kilos'), Q('hueso', 'Hueso'), Q('grasa', 'Grasa'), Q('merma', 'Merma'), { k: 'util', t: 'Aprovechado', f: 'pct', w: 1.3 }, Q('porciones', 'Porciones'), { k: 'gramos', t: 'Gramos por porción', f: 'num', w: 1.7 }],
      filas: d.carnes.filter((c) => c.kilos > 0).map((c) => { const util = c.kilos - c.hueso - c.grasa - c.merma; return { nombre: c.nombre, kilos: c.kilos, hueso: c.hueso, grasa: c.grasa, merma: c.merma, util: util / c.kilos, porciones: c.con_peso, gramos: c.con_peso ? Math.round((util / c.con_peso) * 1000) : null } }) },
    d.proveedores.length > 0 && { id: 'cuyes', titulo: '¿Quién trajo los cuyes?', completo: true, cols: [{ k: 'nombre', t: 'Proveedor', w: 3 }, { k: 'entregas', t: 'Entregas', f: 'num', suma: true }, Q('cantidad', 'Cuyes', 1.2, true), { k: 'parte', t: '% del total', f: 'pct', suma: true, w: 1.2 }, { k: 'ultima', t: 'Última entrega', f: 'fecha', w: 1.4 }],
      filas: d.proveedores.map((p) => ({ nombre: p.nombre, entregas: p.entregas, cantidad: p.cantidad, parte: p.cantidad / suma(d.proveedores, (x) => x.cantidad), ultima: p.ultima })) },
    comprado('papa', '¿Cuánta papa llegó y cuánto costó?'),
    comprado('carne', '¿Cuánta carne llegó y cuánto costó?'),
    meses.length > 1 && { id: 'meses', titulo: '¿Cómo va la venta mes a mes?', completo: true, cols: [nombre, ...meses.map((x) => Q(x, `${MESES_CORTO[Number(x.slice(5)) - 1]} ${x.slice(0, 4)}`))],
      filas: d.carnes.map((c) => ({ nombre: c.nombre, ...Object.fromEntries(meses.map((x) => [x, d.meses.find((y) => y.mes === x && y.nombre === c.nombre)?.cantidad ?? 0])) })) },
    dias.length > 1 && { id: 'dias', titulo: '¿Cuánto se vendió cada día?', completo: true, cols: [{ k: 'dia', t: 'Fecha', f: 'fecha', w: 1.5 }, ...vendidas.map((c) => Q(c.nombre, bonito(c.nombre), 1.15, true))],
      filas: dias.map((f) => ({ dia: f, ...Object.fromEntries(vendidas.map((c) => [c.nombre, 0])), ...pivote(d.por_dia.filter((x) => x.dia === f)) })) },
    d.salidas.length > 0 && { id: 'salidas', titulo: 'Detalle de las salidas escritas a mano', cols: [{ k: 'dia', t: 'Fecha', f: 'fecha', w: 1.3 }, nombre, { k: 'concepto', t: 'Motivo', w: 1.5 }, Q('cantidad', 'Cantidad'), { k: 'observacion', t: 'Observación', w: 3 }],
      filas: d.salidas.map(({ dia, nombre: n, concepto, cantidad, observacion }) => ({ dia, nombre: n, concepto, cantidad, observacion })) },
  ]
  return { titulo: 'Reporte de producción', negocio: 'Restaurante Las Flores', codigo: 'LF', rango, resumen, tarjetas, bloques: bloques.filter((b): b is Bloque => !!b) }
}
