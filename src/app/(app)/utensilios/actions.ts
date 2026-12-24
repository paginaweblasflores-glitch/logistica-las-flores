'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { ParteFaltante } from '@/lib/utensilios'
import { run, check, type ActionResult } from '@/lib/actions'

const txt = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
/** null = no se escribió; false = no válida */
const leerCantidad = (fd: FormData) => { const v = txt(fd, 'cantidad'); if (v === '') return null; const n = Number(v); return Number.isInteger(n) && n >= 0 ? n : false }
const leerCosto = (fd: FormData) => { const v = txt(fd, 'costo'); if (v === '') return null; const n = Number(v); return n >= 0 ? n : false }

/** El jefe agrega o corrige un utensilio de su área (Logística también puede corregir). */
export async function guardarUtensilio(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const id = txt(fd, 'id') || null
    const supabase = await createClient()
    const cantidad = leerCantidad(fd), costo = leerCosto(fd)
    if (cantidad === false) return { error: 'La cantidad debe ser un número entero (0 o más).' }
    if (costo === false) return { error: 'Escriba un precio válido.' }
    const uid = check(await supabase.rpc('fn_ut_guardar_utensilio', {
      p_id: id, p_area: txt(fd, 'area') || null, p_nombre: txt(fd, 'nombre'),
      p_especificacion: txt(fd, 'especificacion'), p_marca: txt(fd, 'marca'), p_ubicacion: txt(fd, 'ubicacion'),
      p_foto: txt(fd, 'foto') || null,
    })) as string
    // cantidad y precio: solo si se escribieron o cambiaron (la cantidad queda registrada como corrección)
    const precioCambio = txt(fd, 'costo') !== txt(fd, 'costo_antes')
    await Promise.all([
      cantidad !== null ? supabase.rpc('fn_ut_poner_cantidad', { p_utensilio: uid, p_cantidad: cantidad }).then(check) : null,
      precioCambio ? supabase.rpc('fn_ut_fijar_costo', { p_utensilio: uid, p_costo: costo }).then(check) : null,
    ])
    revalidatePath('/utensilios')
    return { message: id ? 'Cambios guardados.' : 'Utensilio agregado.' }
  })
}

/** Personal (lista común de todas las áreas): agregar o quitar. Logística y los jefes de área. */
export async function agregarPersonal(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    check(await supabase.rpc('fn_ut_agregar_personal', { p_nombre: txt(fd, 'nombre') }))
    revalidatePath('/utensilios', 'layout')
    return { message: 'Agregado a la lista.' }
  })
}
export async function editarPersonal(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    check(await supabase.rpc('fn_ut_editar_personal', { p_id: txt(fd, 'id'), p_nombre: txt(fd, 'nombre') }))
    revalidatePath('/utensilios', 'layout')
    return { message: 'Nombre corregido.' }
  })
}
export async function quitarPersonal(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    check(await supabase.rpc('fn_ut_quitar_personal', { p_id: txt(fd, 'id') }))
    revalidatePath('/utensilios', 'layout')
    return { message: 'Quitado de la lista.' }
  })
}

/**
 * Conteo del área (puede durar días): «Guardar avance» solo guarda lo contado; «Conteo terminado» actualiza el stock,
 * registra las roturas con su descuento y lo deja en el historial.
 */
export async function guardarConteo(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    type Item = { id: string; contado: number; partes: ParteFaltante[] }
    let items: Item[]
    try { items = JSON.parse(txt(fd, 'items') || '[]') } catch { return { error: 'No se pudo leer el conteo: recargue la página.' } }
    if (items.some((x) => !Number.isInteger(x.contado) || x.contado < 0)) return { error: 'Las cantidades deben ser números enteros (0 o más).' }
    const terminar = txt(fd, 'accion') === 'terminar'
    if (terminar && !items.length) return { error: 'Escriba la cantidad contada de al menos un utensilio.' }
    const supabase = await createClient()
    const args = { p_area: txt(fd, 'area'), p_items: items, p_observacion: txt(fd, 'observacion') || null }
    const id = check(await supabase.rpc(terminar ? 'fn_ut_terminar_conteo' : 'fn_ut_guardar_avance', args)) as string
    if (!terminar) return { message: 'Avance guardado.' }
    revalidatePath('/utensilios', 'layout')
    redirect(`/utensilios/historial/${id}`)
  })
}

/*
 * Desde la lista «Mis utensilios»: la fila se actualiza sola al instante.
 */
export async function guardarCantidadEnLista(id: string, cantidad: number): Promise<ActionResult> {
  return run(async () => {
    if (!Number.isInteger(cantidad) || cantidad < 0) return { error: 'La cantidad debe ser un número entero (0 o más).' }
    const supabase = await createClient()
    check(await supabase.rpc('fn_ut_poner_cantidad', { p_utensilio: id, p_cantidad: cantidad }))
    revalidatePath('/utensilios', 'layout')   // las demás pantallas (conteo, reporte) ven el cambio
    return { ok: true }
  })
}
export async function guardarPrecioEnLista(id: string, costo: number | null): Promise<ActionResult> {
  return run(async () => {
    if (costo !== null && !(costo >= 0)) return { error: 'Escriba un precio válido.' }
    const supabase = await createClient()
    check(await supabase.rpc('fn_ut_fijar_costo', { p_utensilio: id, p_costo: costo }))
    revalidatePath('/utensilios', 'layout')   // las demás pantallas (conteo, reporte) ven el cambio
    return { ok: true }
  })
}
export async function darDeBajaEnLista(id: string): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    check(await supabase.rpc('fn_ut_dar_de_baja', { p_utensilio: id }))
    revalidatePath('/utensilios', 'layout')   // las demás pantallas (conteo, reporte) ven el cambio
    return { ok: true }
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
