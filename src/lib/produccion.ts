import { hoyLima } from '@/lib/format'

/** Producción: venta del día (hojitas), kardex de carnes y cuadernos de papa y carnes. Los cálculos viven en la base (migración 154). */
export type CarneKardex = { id: string; nombre: string; porcion: string | null; unidad: string; hueso_grasa: boolean; merma: boolean; inicial: number }
export type FilaKardex = {
  id: string; producto_id: string; dia: string; tipo: 'ingreso' | 'salida' | 'conteo'; concepto: string; proveedor: string | null; guia: string | null; kilos: number | null; cantidad: number | null
  hueso: number | null; grasa: number | null; merma: number | null; conteo: number | null; observacion: string | null
  /** viene de la hojita del día */ auto: boolean; saldo: number
}
export type DatosKardex = { carnes: CarneKardex[]; filas: FilaKardex[]; conceptos: { codigo: string; nombre: string }[]; proveedores: string[] }
export type DatosVentas = {
  platos: { id: string; nombre: string }[]; recetas: { plato: string; carne: string; factor: number }[]
  carnes: { id: string; nombre: string; porcion: string | null; inicial: number }[]
  otros: { carne: string; dia: string; ingreso: number; salida: number }[]
  dias: Record<string, Record<string, [number, number]>>
}
export type Cuaderno = 'papa' | 'carne'
export type ProductoCuaderno = { id: string; nombre: string; unidad: string; cuaderno: Cuaderno; kardex: boolean; precio: number | null }
export type FilaCuaderno = { id: string; dia: string; cuaderno: Cuaderno; producto_id: string; producto: string; unidad: string; proveedor: string | null; sacos: number | null; cantidad: number | null; precio: number | null; total: number | null; observacion: string | null; kardex: boolean }
export type DatosCuaderno = { productos: ProductoCuaderno[]; filas: FilaCuaderno[]; proveedores: string[] }

export const red2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
/** ?mes=2026-12 válido y no futuro; si no, el de `defecto` */
export const mesValido = (mes: string, defecto = hoyLima()) => (/^20\d\d-(0[1-9]|1[0-2])$/.test(mes) && mes <= hoyLima().slice(0, 7) ? mes : defecto.slice(0, 7))
export const diasDelMes = (mes: string) => {
  const [y, m] = mes.split('-').map(Number)
  return Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`)
}

/** Lo que tenía, entró, salió y queda de cada carne al cerrar `dia`, con lo que esté escrito en la hojita (la misma cuenta de la base). */
export function saldosDelDia(d: DatosVentas, dia: string, hoja: Record<string, [number, number]>) {
  const deHoja = (h: Record<string, [number, number]>, carne: string) =>
    red2(d.recetas.reduce((s, r) => (r.carne === carne ? s + ((h[r.plato]?.[0] ?? 0) + (h[r.plato]?.[1] ?? 0)) * r.factor : s), 0))
  return d.carnes.map((c) => {
    const suyos = d.otros.filter((o) => o.carne === c.id)
    const habia = red2(c.inicial + suyos.filter((o) => o.dia < dia).reduce((s, o) => s + o.ingreso - o.salida, 0)
      - Object.entries(d.dias).filter(([f]) => f < dia).reduce((s, [, h]) => s + deHoja(h, c.id), 0))
    const hoy = suyos.find((o) => o.dia === dia), vendido = deHoja(hoja, c.id)
    return { ...c, habia, ingreso: hoy?.ingreso ?? 0, vendido, otras: hoy?.salida ?? 0, queda: red2(habia + (hoy?.ingreso ?? 0) - vendido - (hoy?.salida ?? 0)) }
  })
}
