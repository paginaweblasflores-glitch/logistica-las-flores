import { createClient } from '@/lib/supabase/server'
import { PageHeader } from '@/components/ui'
import { AgregarPersonal } from './formularios'
import { ListaPersonal } from './lista'

export const metadata = { title: 'Personal' }

/** Una sola lista de personal para todas las áreas: de aquí se elige quién paga una rotura. */
export default async function PersonalPage() {
  const supabase = await createClient()
  const { data, error } = await supabase.from('utensilio_colaborador').select('id, nombre').eq('activo', true).order('nombre')
  if (error) throw error
  return (
    <>
      <PageHeader title="Personal" actions={<AgregarPersonal />} />
      <ListaPersonal personal={data ?? []} />
    </>
  )
}
