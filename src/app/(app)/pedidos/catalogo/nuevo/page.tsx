import { createClient } from '@/lib/supabase/server'
import type { ProductoArea } from '@/lib/pedidos'
import { PageHeader } from '@/components/ui'
import { FormularioProducto } from './formulario'

export const metadata = { title: 'Agregar producto' }

export default async function NuevoProductoVerdurasPage() {
  const { data, error } = await (await createClient()).rpc('fn_pd_catalogo')
  if (error) throw error
  return (
    <>
      <PageHeader title="Agregar producto" back={{ href: '/pedidos/catalogo', label: 'Catálogo' }} />
      <FormularioProducto productos={(data ?? []) as ProductoArea[]} />
    </>
  )
}
