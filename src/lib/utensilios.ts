/**
 * Utensilios y roturas: un mundo aparte del almacén (sus propias tablas utensilio_*; nada de productos ni stock).
 * Cada área (Salón, Bar, Repostería, Azafate, Cocina) tiene su usuario y ve solo lo suyo; Logística ve todas
 * las áreas y fija los costos. La base filtra por área (RLS) y valida cada registro en sus funciones fn_ut_*.
 */
import { hoyLima, MESES } from '@/lib/format'

export type AreaUt = { id: string; nombre: string }

/** Foto del bucket público «utensilios» (la ruta se guarda en la base; la dirección se arma aquí, sin consultar) */
export const fotoUtensilio = (ruta: string | null | undefined) =>
  ruta ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/utensilios/${ruta}` : null

/** «2026-12» → «Diciembre 2026» */
export const nombreMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`

/** Mes siguiente: «2026-12» → «2027-01» */
export function mesSiguiente(mes: string) {
  const [a, m] = mes.split('-').map(Number)
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`
}

/**
 * Cierre automático (igual que fn_ut_mes_abierto en la base): un mes queda abierto hasta el día 1 del mes
 * siguiente inclusive (el día del reporte) y se cierra solo desde el día 2.
 */
export function mesAbierto(mes: string, hoy = hoyLima()) {
  const ayer = new Date(`${hoy}T12:00:00Z`)
  ayer.setUTCDate(ayer.getUTCDate() - 1)
  return mes >= ayer.toISOString().slice(0, 7)
}

/** Primer día en que todavía se pueden registrar roturas (el mes de «ayer») */
export function primerDiaAbierto(hoy = hoyLima()) {
  const ayer = new Date(`${hoy}T12:00:00Z`)
  ayer.setUTCDate(ayer.getUTCDate() - 1)
  return `${ayer.toISOString().slice(0, 7)}-01`
}

/** Parte de lo que faltó en un conteo: rotura (con responsables y descuento) u otro motivo (sin descuento). */
export type ParteFaltante = { cantidad: number; motivo: 'rotura' | 'otro' | null; explicacion: string | null; responsables: string[] }
