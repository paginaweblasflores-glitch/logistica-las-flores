'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { run, check, type ActionResult } from '@/lib/actions'

const txt = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()

/** Iniciar conteo: un conteo por almacén (o todos los del negocio); el almacén queda congelado hasta cerrarlo */
export async function iniciarConteo(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const almacenes = txt(fd, 'almacenes').split(',').filter(Boolean)
    if (!almacenes.length) return { error: 'Elija el almacén que va a contar.' }
    const supabase = await createClient()
    const n = check(await supabase.rpc('fn_cnt_iniciar', { p_almacenes: almacenes, p_responsable: txt(fd, 'responsable') })) as number
    revalidatePath('/inventario/conteo')
    return { message: n === 1 ? 'Conteo iniciado: el almacén quedó congelado.' : `Conteo iniciado en ${n} almacenes: quedaron congelados.` }
  })
}

/** Lo que se escribe en la tabla (cantidad física, observación o precio): se guarda al salir de la casilla */
export async function guardarConteo(conteo: string, items: { id: string; cantidad_fisica?: string; observacion?: string; precio?: string }[]): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    check(await supabase.rpc('fn_cnt_guardar', { p_conteo: conteo, p_items: items }))
  })
}

/** Cerrar: el stock se ajusta a lo contado y queda el descuento al responsable; el almacén se descongela */
export async function cerrarConteo(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    const r = check(await supabase.rpc('fn_cnt_cerrar', { p_conteo: txt(fd, 'conteo') })) as { numero: string; descuento: number }
    revalidatePath('/inventario', 'layout')
    return { message: `Conteo ${r.numero} cerrado: stock ajustado y descuento de S/ ${Number(r.descuento).toFixed(2)}.` }
  })
}

/** Anular: se descarta sin tocar el stock; el almacén se descongela */
export async function anularConteo(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    check(await supabase.rpc('fn_cnt_anular', { p_conteo: txt(fd, 'conteo') }))
    revalidatePath('/inventario/conteo')
    return { message: 'Conteo anulado: el almacén ya puede registrar movimientos.' }
  })
}
