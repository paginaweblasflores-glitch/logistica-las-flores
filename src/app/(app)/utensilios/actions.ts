'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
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

/** Desde la lista: la cantidad (y el precio, si lo sabe) de un utensilio que aún no la tiene; o solo el precio. */
export async function ponerCantidadPrecio(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const id = txt(fd, 'id'), cantidad = leerCantidad(fd), costo = leerCosto(fd)
    if (cantidad === false) return { error: 'La cantidad debe ser un número entero (0 o más).' }
    if (costo === false) return { error: 'Escriba un precio válido.' }
    if (cantidad === null && costo === null) return { error: 'Escriba la cantidad.' }
    const supabase = await createClient()
    await Promise.all([
      cantidad !== null ? supabase.rpc('fn_ut_poner_cantidad', { p_utensilio: id, p_cantidad: cantidad }).then(check) : null,
      costo !== null ? supabase.rpc('fn_ut_fijar_costo', { p_utensilio: id, p_costo: costo }).then(check) : null,
    ])
    revalidatePath('/utensilios')
    return { message: 'Guardado.' }
  })
}

/** Dar de baja: deja de salir en la lista, el conteo y las roturas (su historial queda). */
export async function darDeBaja(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    check(await supabase.rpc('fn_ut_dar_de_baja', { p_utensilio: txt(fd, 'id') }))
    revalidatePath('/utensilios')
    return { message: 'Utensilio dado de baja.' }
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
export async function quitarPersonal(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const supabase = await createClient()
    check(await supabase.rpc('fn_ut_quitar_personal', { p_id: txt(fd, 'id') }))
    revalidatePath('/utensilios', 'layout')
    return { message: 'Quitado de la lista.' }
  })
}

/** Logística corrige el costo desde la lista (rige desde ahora). */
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
