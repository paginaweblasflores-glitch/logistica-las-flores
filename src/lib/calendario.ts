/** Tipos de actividad del calendario de Logística, con los colores de su «Calendario logístico 2027». */
export const TIPOS_ACTIVIDAD = {
  mensual: { nombre: 'Información mensual', punto: 'bg-leaf-500', marca: 'bg-lime-200 text-lime-950' },
  almacen_lf: { nombre: 'Almacén Las Flores', punto: 'bg-stone-500', marca: 'bg-stone-300 text-stone-900' },
  almacen_um: { nombre: 'Almacén Umaru', punto: 'bg-violet-500', marca: 'bg-violet-200 text-violet-950' },
  carnes: { nombre: 'Carnes', punto: 'bg-amber-500', marca: 'bg-amber-200 text-amber-950' },
  cafetines: { nombre: 'Cafetines y cajas', punto: 'bg-sky-500', marca: 'bg-sky-200 text-sky-950' },
  otro: { nombre: 'Otra actividad', punto: 'bg-brand-500', marca: 'bg-brand-100 text-brand-800' },
} as const
export type TipoActividad = keyof typeof TIPOS_ACTIVIDAD
export const esTipoActividad = (v: string): v is TipoActividad => Object.hasOwn(TIPOS_ACTIVIDAD, v)

export type Actividad = { id: string; fecha: string; tipo: TipoActividad; titulo: string; detalle: string | null; dias_aviso: number }

/** Días de aviso si no se cambia */
export const DIAS_AVISO = 1

const iso = (d: Date) => d.toISOString().slice(0, 10)
/** Suma meses a «2027-01» */
export function moverMes(mes: string, n: number) {
  const [a, m] = mes.split('-').map(Number)
  return iso(new Date(Date.UTC(a, m - 1 + n, 1))).slice(0, 7)
}
/** Las casillas del mes de lunes a domingo; null = casilla vacía antes o después del mes. */
export function casillasDelMes(mes: string): (string | null)[] {
  const [a, m] = mes.split('-').map(Number)
  const antes = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate()
  const total = Math.ceil((antes + dias) / 7) * 7
  return Array.from({ length: total }, (_, i) => (i < antes || i >= antes + dias ? null : iso(new Date(Date.UTC(a, m - 1, i - antes + 1)))))
}
