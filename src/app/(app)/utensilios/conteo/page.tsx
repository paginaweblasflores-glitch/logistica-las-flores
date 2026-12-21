import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { fotoUtensilio } from '@/lib/utensilios'
import { PageHeader } from '@/components/ui'
import { areaElegida } from '../datos'
import { FormConteo } from './formulario'

export const metadata = { title: 'Conteo de utensilios' }

export default async function ConteoPage() {
  const { jefe, area } = await areaElegida(undefined)
  if (!jefe || !area) redirect('/utensilios')
  const supabase = await createClient()
  const [{ data, error }, { data: ps, error: e2 }] = await Promise.all([
    supabase.from('utensilio').select('id, nombre, especificacion, marca, ubicacion, foto, stock, contado_at, costo')
      .eq('area_id', area.id).eq('activo', true).order('nombre'),
    supabase.from('utensilio_colaborador').select('nombre').eq('activo', true).order('nombre'),
  ])
  if (error || e2) throw error ?? e2
  const lista = (data ?? []).map((u) => ({ ...u, foto: fotoUtensilio(u.foto) }))
  return (
    <>
      <PageHeader title={`Conteo · ${area.nombre}`} back={{ href: '/utensilios', label: 'Mis utensilios' }}
        description="Lo que escriba pasa a ser el stock real; lo que deje en blanco no cambia. Si falta algo, indique si fue rotura (y quién) u otro motivo." />
      <FormConteo area={area.id} lista={lista} personal={(ps ?? []).map((p) => p.nombre)} />
    </>
  )
}
