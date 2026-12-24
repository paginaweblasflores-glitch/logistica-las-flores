/**
 * Categorías abiertas de cada tabla, en memoria de la pestaña: al ir a otro módulo y volver se ven como se dejaron;
 * al recargar la página (F5) o borrar lo escrito en el buscador, todo vuelve a empezar cerrado.
 */
const NINGUNA: ReadonlySet<string> = new Set()
const porTabla = new Map<string, ReadonlySet<string>>()
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())

export function suscribir(f: () => void) { oyentes.add(f); return () => { oyentes.delete(f) } }
export const abiertasDe = (tabla: string) => porTabla.get(tabla) ?? NINGUNA
export const ningunaAbierta = () => NINGUNA

export function alternarCategoria(tabla: string, categoria: string) {
  const n = new Set(abiertasDe(tabla))
  if (!n.delete(categoria)) n.add(categoria)
  porTabla.set(tabla, n)
  avisar()
}
export function cerrarCategorias() { porTabla.clear(); avisar() }
