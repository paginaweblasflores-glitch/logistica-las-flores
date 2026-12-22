import { Package, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { nombreUnidad, type ProductoArea } from '@/lib/pedidos'
import { fmtInt } from '@/lib/format'
import { sp } from '@/lib/utils'
import { EmptyState, FilterBar, FilterField, LinkButton, PageHeader, Section, Table, Td, Th } from '@/components/ui'

export const metadata = { title: 'Catálogo de verduras' }

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** Los productos que piden las áreas: una sola lista para todas, con nombre único. Se agrega; no se edita ni se elimina. */
export default async function CatalogoVerdurasPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()])
  const q = sp(params, 'q')
  const { data, error } = await supabase.rpc('fn_pd_catalogo')
  if (error) throw error
  const productos = ((data ?? []) as ProductoArea[]).filter((p) => norm(p.nombre).includes(norm(q)))
  return (
    <>
      <PageHeader title="Catálogo de verduras y frutas"
        actions={<LinkButton href="/pedidos/catalogo/nuevo"><Plus className="size-4" /> Agregar producto</LinkButton>} />
      <FilterBar>
        <FilterField label="Buscar producto" className="min-w-56 flex-1 sm:max-w-sm"><input name="q" defaultValue={q} className="field" /></FilterField>
      </FilterBar>
      <Section icon={Package} title="Productos" stats={[{ label: 'Productos', value: fmtInt(productos.length) }]} bodyClassName="p-0">
        {productos.length ? (
          <Table>
            <thead><tr><Th className="w-14">Ítem</Th><Th>Producto</Th><Th>Unidad</Th></tr></thead>
            <tbody>{productos.map((p, i) => (
              <tr key={p.id}><Td className="text-muted tabular">{i + 1}</Td><Td className="font-semibold">{p.nombre}</Td><Td>{nombreUnidad(p.unidad)}</Td></tr>
            ))}</tbody>
          </Table>
        ) : <EmptyState title="Sin coincidencias" />}
      </Section>
    </>
  )
}
