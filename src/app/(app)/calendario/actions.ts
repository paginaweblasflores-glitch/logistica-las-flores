'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { run, afecto, check, type ActionResult } from '@/lib/actions'
import { esTipoActividad } from '@/lib/calendario'

const txt = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()

/** Agrega una actividad o guarda sus cambios (con id). La campanita se actualiza con ella. */
export async function guardarActividad(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const id = txt(fd, 'id'), fecha = txt(fd, 'fecha'), tipo = txt(fd, 'tipo'), titulo = txt(fd, 'titulo').toUpperCase()
    const dias = txt(fd, 'dias_aviso') === '' ? NaN : Number(txt(fd, 'dias_aviso'))
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { error: 'Elija la fecha.' }
    if (!titulo) return { error: 'Escriba qué hay que hacer.' }
    if (!esTipoActividad(tipo)) return { error: 'Elija el tipo.' }
    if (!Number.isInteger(dias) || dias < 0 || dias > 60) return { error: 'Los días de aviso van de 0 a 60.' }
    const datos = { fecha, tipo, titulo, detalle: txt(fd, 'detalle') || null, dias_aviso: dias }
    const supabase = await createClient()
    if (id) afecto(await supabase.from('calendario_actividad').update(datos).eq('id', id).select('id'), 'Esa actividad ya no existe.')
    else check(await supabase.from('calendario_actividad').insert(datos))
    revalidatePath('/', 'layout')
    return { message: id ? 'Cambios guardados.' : 'Agregado al calendario.' }
  })
}

export async function eliminarActividad(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    afecto(await supabase.from('calendario_actividad').delete().eq('id', txt(fd, 'id')).select('id'), 'Esa actividad ya no existe.')
    revalidatePath('/', 'layout')
    return { message: 'Eliminado del calendario.' }
  })
}
