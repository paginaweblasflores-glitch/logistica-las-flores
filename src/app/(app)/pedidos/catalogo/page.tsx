import { Package } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getPanel, getUsuario } from '@/lib/session'
import { type ProductoArea } from '@/lib/pedidos'
import { fmtInt } from '@/lib/format'
import { sp } from '@/lib/utils'
import { EmptyState, FilterBar, FilterField, PageHeader, Section } from '@/components/ui'
import { AgregarProducto } from './agregar'
import { TablaCatalogo } from './tabla'

export const metadata = { title: 'Catálogo de verduras' }

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** Los productos que piden las áreas: una sola lista para todas, con nombre único. Las áreas agregan; Logística también edita y elimina. */
export default async function CatalogoVerdurasPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const [params, supabase, panel, usuario] = await Promise.all([searchParams, createClient(), getPanel(), getUsuario()])
  const q = sp(params, 'q')
  const { data, error } = await supabase.rpc('fn_pd_catalogo')
  if (error) throw error
  const todos = (data ?? []) as ProductoArea[]
  const soloVe = usuario.rol === 'consulta'
  const productos = todos.filter((p) => norm(p.nombre).includes(norm(q)))
  return (
    <>
      <PageHeader title="Catálogo de verduras y frutas" actions={soloVe ? undefined : <AgregarProducto productos={todos} />} />
      <FilterBar>
        <FilterField label="Buscar producto" className="min-w-56 flex-1 sm:max-w-sm"><input name="q" defaultValue={q} className="field" /></FilterField>
      </FilterBar>
      <Section icon={Package} title="Productos" stats={[{ label: 'Productos', value: fmtInt(productos.length) }]} bodyClassName="p-0">
        {productos.length ? (
          <TablaCatalogo productos={productos} todos={todos} editable={panel === 'logistica' && !soloVe} />
        ) : <EmptyState title="Sin coincidencias" />}
      </Section>
    </>
  )
}
