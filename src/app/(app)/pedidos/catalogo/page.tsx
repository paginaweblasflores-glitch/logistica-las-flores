import { createClient } from '@/lib/supabase/server'
import { getPanel, getUsuario } from '@/lib/session'
import { type ProductoArea } from '@/lib/pedidos'
import { PageHeader } from '@/components/ui'
import { AgregarProducto } from './agregar'
import { ListaCatalogo } from './tabla'

export const metadata = { title: 'Catálogo de verduras' }

/** Los productos que piden las áreas: una sola lista para todas, con nombre único. Las áreas agregan; Logística también edita y elimina. */
export default async function CatalogoVerdurasPage() {
  const [supabase, panel, usuario] = await Promise.all([createClient(), getPanel(), getUsuario()])
  const { data, error } = await supabase.rpc('fn_pd_catalogo')
  if (error) throw error
  const todos = (data ?? []) as ProductoArea[]
  const soloVe = usuario.rol === 'consulta'
  return (
    <>
      <PageHeader title="Catálogo de verduras y frutas" actions={soloVe ? undefined : <AgregarProducto productos={todos} />} />
      <ListaCatalogo todos={todos} editable={panel === 'logistica' && !soloVe} />
    </>
  )
}
