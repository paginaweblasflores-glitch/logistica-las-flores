/** Primera palabra sin tildes ni plural, para avisar «ya hay parecidos» antes de crear un producto */
const raiz = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().split(/\s+/)[0].replace(/(es|s)$/, '')

/** Productos del catálogo que se parecen a lo escrito */
export const parecidosA = (productos: { nombre: string }[], nombre: string) =>
  productos.filter((p) => raiz(p.nombre) === raiz(nombre)).slice(0, 5).map((p) => p.nombre)
