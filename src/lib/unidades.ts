/**
 * Cantidades en las dos unidades del producto: la chica (en la que se guarda el stock: kilo, unidad…) y su
 * presentación grande (saco, caja…, con cuánto trae). Ej.: 130 kg con «Saco, trae 50» → «2 sacos + 30 KG».
 */
const n3 = (n: number) => n.toLocaleString('es-PE', { maximumFractionDigits: 3 })
/**
 * Plural de una unidad según la cantidad: 1 Caja · 5 Cajas · 3 Paquetes · 2 Unidades · 4 Galones.
 * Las abreviaturas (UND, KG, L, ML) no cambian; con 1 (o −1) queda en singular.
 */
export function pluralUnidad(s: string, n: number) {
  if (!s || Math.abs(n) === 1 || /^[A-ZÑ]{1,4}\.?$/.test(s)) return s
  if (/[aeiouáéíóú]$/i.test(s)) return `${s}s`
  // termina en consonante: «es», sin la tilde de la última sílaba (Galón → Galones) y z → ces (Cruz → Cruces)
  const sin = s.replace(/[áéíóú](?=[^aeiouáéíóú]*$)/i, (v) => v.normalize('NFD').replace(/[̀-ͯ]/g, ''))
  return /z$/i.test(sin) ? `${sin.slice(0, -1)}${sin.endsWith('Z') ? 'CES' : 'ces'}` : `${sin}${/[A-ZÑ]$/.test(sin) ? 'ES' : 'es'}`
}
const plural = pluralUnidad

/** «5 Cajas», «1 Caja», «2.5 KG»: la cantidad con su unidad en singular o plural */
export const cantidadCon = (cantidad: number | string | null | undefined, unidad: string | null | undefined) =>
  `${n3(Number(cantidad) || 0)} ${pluralUnidad(unidad ?? '', Number(cantidad) || 0)}`.trim()

/** La cantidad en la presentación grande («2 sacos + 30 KG»); null si no tiene o no llega a una */
export function enGrande(cantidad: number | string | null | undefined, unidad: string, presentacion?: string | null, trae?: number | string | null) {
  const q = Number(cantidad) || 0
  const t = Number(trae)
  if (!presentacion || !(t > 0) || Math.abs(q) < t) return null
  const enteras = Math.trunc(q / t)
  const resto = Math.round((q - enteras * t) * 1000) / 1000
  return `${n3(enteras)} ${plural(presentacion.toLowerCase(), Math.abs(enteras))}${resto ? ` + ${n3(resto)} ${unidad}` : ''}`
}

/** Las dos a la vez: «130 KG · 2 sacos + 30 KG» (sin presentación, solo la chica) */
export function enDosUnidades(cantidad: number | string | null | undefined, unidad: string, presentacion?: string | null, trae?: number | string | null) {
  const chica = `${n3(Number(cantidad) || 0)} ${unidad}`
  const grande = enGrande(cantidad, unidad, presentacion, trae)
  return grande ? `${chica} · ${grande}` : chica
}
