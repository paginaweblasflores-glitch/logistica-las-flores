/** Primera palabra sin tildes ni plural, para avisar «ya hay parecidos» antes de crear un producto */
const raiz = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().split(/\s+/)[0].replace(/(es|s)$/, '')

/** Productos del catálogo que se parecen a lo escrito */
export const parecidosA = (productos: { nombre: string }[], nombre: string) =>
  productos.filter((p) => raiz(p.nombre) === raiz(nombre)).slice(0, 5).map((p) => p.nombre)

/** Lo que se confirma antes de crear un producto: es de todas las áreas y después nadie lo cambia ni lo borra. */
export function avisoProductoNuevo(productos: { nombre: string }[], nombre: string) {
  const parecidos = parecidosA(productos, nombre)
  return `¿Agregar «${nombre.trim().toUpperCase()}» para todas las áreas?\nDespués no se puede cambiar ni borrar.${parecidos.length ? `\n\nYa hay parecidos: ${parecidos.join(', ')}. Si es uno de ellos, cancele y use ese.` : ''}`
}
