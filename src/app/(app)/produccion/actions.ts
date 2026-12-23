'use server'

import { revalidatePath } from 'next/cache'
import { check, run, type ActionResult } from '@/lib/actions'
import { createClient } from '@/lib/supabase/server'
import { toNumber } from '@/lib/utils'

const refrescar = () => revalidatePath('/produccion', 'layout')

/** «1,5» → 1.5; vacío → null; si no es un número, lo dice */
function numeros(v: Record<string, string>, campos: Record<string, string>) {
  return Object.fromEntries(Object.entries(campos).map(([k, nombre]) => {
    const n = toNumber(v[k])
    if (v[k]?.trim() && n === null) throw new Error(`Revise ${nombre}: escriba solo el número.`)
    return [k, n]
  }))
}

/** Kardex: registra una fila o corrige una (`id`). */
export async function guardarMovimiento(id: string | null, v: Record<string, string>): Promise<ActionResult> {
  return run(async () => {
    const p = { ...v, ...numeros(v, { kilos: 'el peso', ingreso: 'el ingreso', egreso: 'el egreso', hueso: 'el hueso', grasa: 'la grasa', merma: 'la merma', conteo: 'el conteo' }) }
    const nuevo = check(await (await createClient()).rpc('fn_prod_guardar_mov', { p_id: id, p }))
    refrescar()
    return { ok: true, id: nuevo as string }
  })
}

export async function anularMovimiento(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    check(await (await createClient()).rpc('fn_prod_anular', { p_id: String(fd.get('id')), p_motivo: String(fd.get('motivo') ?? '') }))
    refrescar()
    return { ok: true, message: 'Anulado.' }
  })
}

/** Las dos hojitas de un día: el kardex de ese día se rehace con lo que digan. */
export async function guardarVenta(fecha: string, lineas: { plato_id: string; hoja1: number; hoja2: number }[]): Promise<ActionResult> {
  return run(async () => {
    check(await (await createClient()).rpc('fn_prod_guardar_venta', { p_fecha: fecha, p_lineas: lineas }))
    refrescar()
    return { ok: true }
  })
}

/** Cuadernos de papa y de carnes. */
export async function guardarCompra(id: string | null, v: Record<string, string>): Promise<ActionResult> {
  return run(async () => {
    const p = { ...v, ...numeros(v, { sacos: 'los sacos', cantidad: 'la cantidad', precio: 'el precio' }) }
    const nuevo = check(await (await createClient()).rpc('fn_prod_guardar_compra', { p_id: id, p }))
    refrescar()
    return { ok: true, id: nuevo as string }
  })
}

/** Precio del mes de una carne. */
export async function precioDelMes(producto: string, mes: string, precio: string): Promise<ActionResult> {
  return run(async () => {
    check(await (await createClient()).rpc('fn_prod_precio_mes', { p_producto: producto, p_mes: `${mes}-01`, p_precio: numeros({ precio }, { precio: 'el precio' }).precio }))
    refrescar()
    return { ok: true }
  })
}

/** Diagrama: marca una función en un día o la deja vacía. */
export async function marcarFuncion(funcion: string, fecha: string, estado: 'ok' | 'proceso' | 'no' | null): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    if (estado) check(await supabase.from('prod_funcion_marca').upsert({ funcion_id: funcion, fecha, estado }))
    else check(await supabase.from('prod_funcion_marca').delete().eq('funcion_id', funcion).eq('fecha', fecha))
    return { ok: true }
  })
}
