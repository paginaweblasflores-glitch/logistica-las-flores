/** Sin tildes ni mayúsculas, para buscar y comparar. */
export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** ¿El texto tiene todas las palabras buscadas, en cualquier orden? */
export function contiene(texto: string, busca: string) {
  const t = norm(texto)
  return norm(busca).split(/\s+/).every((p) => t.includes(p))
}
