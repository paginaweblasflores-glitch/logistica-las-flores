import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { fotoUtensilio, type ParteFaltante } from '@/lib/utensilios'
import { PageHeader } from '@/components/ui'
import { areaElegida } from '../datos'
import { fmtDate } from '@/lib/format'
import { FormConteo, type Fila } from './formulario'

export const metadata = { title: 'Conteo de utensilios' }

export default async function ConteoPage() {
  const { jefe, area } = await areaElegida(undefined)
  if (!jefe || !area) redirect('/utensilios')
  const supabase = await createClient()
  const [{ data, error }, { data: ps, error: e2 }, { data: abierto, error: e3 }] = await Promise.all([
    supabase.from('utensilio').select('id, nombre, especificacion, marca, ubicacion, foto, stock, contado_at, costo')
      .eq('area_id', area.id).eq('activo', true).order('nombre'),
    supabase.from('utensilio_colaborador').select('nombre').eq('activo', true).order('nombre'),
    // el conteo en curso (puede durar días): lo ya guardado
    supabase.from('utensilio_conteo').select('numero, fecha, observacion, detalle:utensilio_conteo_detalle(utensilio_id, contado, partes)')
      .eq('area_id', area.id).eq('estado', 'abierto').maybeSingle(),
  ])
  if (error || e2 || e3) throw error ?? e2 ?? e3
  type Det = { utensilio_id: string; contado: number; partes: ParteFaltante[] }
  const guardado: Record<string, Fila> = {}
  for (const d of (abierto?.detalle ?? []) as Det[]) {
    guardado[d.utensilio_id] = { contado: String(d.contado), partes: d.partes.map((p, _, todas) => ({ cantidad: todas.length > 1 ? String(p.cantidad) : null, motivo: p.motivo ?? '', explicacion: p.explicacion ?? '', responsables: p.responsables })) }
  }
  const lista = (data ?? []).map((u) => ({ ...u, foto: fotoUtensilio(u.foto) }))
  return (
    <>
      <PageHeader title={`Conteo${abierto ? ` N° ${abierto.numero}` : ''} · ${area.nombre}`} back={{ href: '/utensilios', label: 'Mis utensilios' }}
        description={abierto ? `En curso desde el ${fmtDate(abierto.fecha)}` : undefined} />
      <FormConteo area={area.id} lista={lista} personal={(ps ?? []).map((p) => p.nombre)} guardado={guardado} observacion={abierto?.observacion ?? ''} />
    </>
  )
}
