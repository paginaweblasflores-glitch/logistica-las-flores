import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getPanel } from '@/lib/session'
import { fotoUtensilio } from '@/lib/utensilios'
import { PageHeader } from '@/components/ui'
import { FichaUtensilio } from '../ficha'

export const metadata = { title: 'Utensilio' }

export default async function UtensilioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const [panel, { data: u }] = await Promise.all([
    getPanel(),
    // la base solo lo muestra si es del área del usuario (o a Logística)
    supabase.from('utensilio').select('id, area_id, nombre, especificacion, marca, ubicacion, foto, area:area_id(nombre)').eq('id', id).maybeSingle(),
  ])
  if (!u) notFound()
  const volver = panel === 'utensilios' ? '/utensilios' : `/utensilios?area=${u.area_id}`
  const areaNombre = (u.area as unknown as { nombre: string } | null)?.nombre ?? ''
  return (
    <>
      <PageHeader title={u.nombre} back={{ href: volver, label: `Utensilios · ${areaNombre}` }} description="Corrija los datos del utensilio. La cantidad cambia solo con el conteo y las roturas." />
      <FichaUtensilio area={u.area_id} volver={volver} datos={{ ...u, foto: fotoUtensilio(u.foto) }} />
    </>
  )
}
