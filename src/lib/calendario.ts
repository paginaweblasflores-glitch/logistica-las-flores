/** Colores de los tipos de actividad (los 6 primeros, los de su «Calendario logístico 2027»; el resto, para los tipos nuevos). */
const COLORES = {
  verde: { punto: 'bg-leaf-500', marca: 'bg-lime-200 text-lime-950' },
  plomo: { punto: 'bg-stone-500', marca: 'bg-stone-300 text-stone-900' },
  morado: { punto: 'bg-violet-500', marca: 'bg-violet-200 text-violet-950' },
  dorado: { punto: 'bg-amber-500', marca: 'bg-amber-200 text-amber-950' },
  celeste: { punto: 'bg-sky-500', marca: 'bg-sky-200 text-sky-950' },
  rojo: { punto: 'bg-brand-500', marca: 'bg-brand-100 text-brand-800' },
  turquesa: { punto: 'bg-teal-600', marca: 'bg-teal-200 text-teal-950' },
  rosa: { punto: 'bg-pink-500', marca: 'bg-pink-200 text-pink-950' },
  azul: { punto: 'bg-blue-700', marca: 'bg-blue-200 text-blue-950' },
  cafe: { punto: 'bg-orange-900', marca: 'bg-orange-200 text-orange-950' },
  fucsia: { punto: 'bg-fuchsia-600', marca: 'bg-fuchsia-200 text-fuchsia-950' },
  esmeralda: { punto: 'bg-emerald-600', marca: 'bg-emerald-200 text-emerald-950' },
} as const
export const colorDe = (color: string) => COLORES[color as keyof typeof COLORES] ?? COLORES.rojo

/** Tipo de actividad: se elige o se escribe uno nuevo, que queda en la lista */
export type TipoActividad = { nombre: string; color: string }
export const TIPO_INICIAL = 'Otra actividad'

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
