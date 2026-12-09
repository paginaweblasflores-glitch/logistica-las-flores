'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { run, check, type ActionResult } from '@/lib/actions'

const txt = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()

/** El jefe agrega o corrige un utensilio de su área (Logística también puede corregir). */
export async function guardarUtensilio(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const id = txt(fd, 'id') || null
    const supabase = await createClient()
    check(await supabase.rpc('fn_ut_guardar_utensilio', {
      p_id: id, p_area: txt(fd, 'area') || null, p_nombre: txt(fd, 'nombre'),
      p_especificacion: txt(fd, 'especificacion'), p_marca: txt(fd, 'marca'), p_ubicacion: txt(fd, 'ubicacion'),
      p_foto: txt(fd, 'foto') || null,
    }))
    revalidatePath('/utensilios')
    if (!id) return { message: 'Utensilio agregado. Escriba su cantidad en el próximo conteo.' }
    return { message: 'Cambios guardados.' }
  })
}

/** Fernanda fija el costo de un utensilio (rige desde ahora). */
export async function fijarCosto(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const valor = txt(fd, 'costo')
    const costo = valor === '' ? null : Number(valor)
    if (costo !== null && !(costo >= 0)) return { error: 'Escriba un costo válido.' }
    const supabase = await createClient()
    check(await supabase.rpc('fn_ut_fijar_costo', { p_utensilio: txt(fd, 'id'), p_costo: costo }))
    revalidatePath('/utensilios')
    return { message: 'Costo guardado.' }
  })
}

/** Conteo del área: lo contado pasa a ser el stock real. */
export async function registrarConteo(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const items = fd.getAll('id').map((id, i) => ({ id: String(id), contado: String(fd.getAll('contado')[i] ?? '').trim() }))
      .filter((x) => x.contado !== '')
      .map((x) => ({ id: x.id, contado: Number(x.contado) }))
    if (!items.length) return { error: 'Escriba la cantidad contada de al menos un utensilio.' }
    if (items.some((x) => !Number.isInteger(x.contado) || x.contado < 0)) return { error: 'Las cantidades deben ser números enteros (0 o más).' }
    const supabase = await createClient()
    check(await supabase.rpc('fn_ut_registrar_conteo', { p_area: txt(fd, 'area'), p_items: items, p_observacion: txt(fd, 'observacion') || null }))
    revalidatePath('/utensilios')
    redirect(`/utensilios?conteo=${items.length}`)
  })
}

/** Rotura: resta el stock y queda para el descuento del mes. Avisa que hay que reponer. */
export async function registrarRotura(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const reconoce = txt(fd, 'reconoce') === 'si'
    const colaboradores = reconoce ? [txt(fd, 'responsable')] : fd.getAll('involucrado').map(String)
    const supabase = await createClient()
    const r = check(await supabase.rpc('fn_ut_registrar_rotura', {
      p_utensilio: txt(fd, 'utensilio'), p_fecha: txt(fd, 'fecha'), p_cantidad: Number(txt(fd, 'cantidad')),
      p_colaboradores: colaboradores.filter((c) => c.trim()), p_reconocida: reconoce,
      p_observacion: txt(fd, 'observacion') || null, p_foto: txt(fd, 'foto') || null,
    })) as { nombre: string; cantidad: number; queda: number }
    revalidatePath('/utensilios')
    return { message: `Rotura registrada: ${r.cantidad} ${r.nombre}. Hay que reponer ${r.cantidad} (quedan ${r.queda}).` }
  })
}

/** Anula una rotura mal registrada (mes abierto): devuelve el stock. */
export async function anularRotura(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    check(await supabase.rpc('fn_ut_anular_rotura', { p_id: txt(fd, 'id') }))
    revalidatePath('/utensilios')
    return { message: 'Rotura anulada: el stock volvió.' }
  })
}
