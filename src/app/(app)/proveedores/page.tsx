import { Building2, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { sp } from '@/lib/utils'
import { paginar } from '@/lib/paginacion'
import { PageHeader, Section, FilterBar, FilterField, Pagination, EmptyState, LinkButton } from '@/components/ui'
import { Select } from '@/components/select'
import { ExportButton } from '@/components/export-button'
import { COMPROBANTES } from '@/lib/proveedor-tipo'
import { getPanel } from '@/lib/session'
import { DirectorioContable, TablaProveedores, type FilaProveedor } from './tabla'

export const metadata = { title: 'Proveedores' }

const CAMPOS = 'id, ruc, dni, razon_social, subcategoria, contacto, telefono, direccion, forma_pedido, comprobante, emite_guia, es_transportista, fecha_registro'

export default async function ProveedoresPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams
  const [supabase, panel] = await Promise.all([createClient(), getPanel()])
  // la contadora solo consulta: todo el directorio, y filtra en los encabezados de la tabla
  if (panel === 'contabilidad') {
    const { data, error } = await supabase.from('proveedor').select(CAMPOS).eq('activo', true).order('razon_social')
    if (error) throw error
    return <DirectorioContable proveedores={data as FilaProveedor[]} />
  }

  const { from, to } = paginar(params)
  const q = sp(params, 'q'), comprobante = sp(params, 'comprobante'), guia = sp(params, 'guia')

  let query = supabase.from('proveedor')
    .select(CAMPOS, { count: 'exact' })
  // solo los activos (los eliminados con historial quedan inactivos)
  query = query.eq('activo', true)
  if (q) { const s = q.replace(/[,()]/g, ' '); query = query.or(`razon_social.ilike.%${s}%,nombre_comercial.ilike.%${s}%,contacto.ilike.%${s}%`) }
  if (comprobante === 'sin') query = query.is('comprobante', null)
  else if (comprobante) query = query.eq('comprobante', comprobante)
  if (guia === 'si' || guia === 'no') query = query.eq('emite_guia', guia === 'si')
  // los proveedores nuevos de cada mes están en Reportes
  const { data, count } = await query.order('razon_social').range(from, to)

  return (
    <>
      <PageHeader title="Proveedores"
        actions={<>
          <ExportButton filename="proveedores" table="proveedor" order="razon_social"
            columns={{ fecha_registro: 'Fecha', razon_social: 'Empresa / proveedor', subcategoria: 'Descripción del producto', comprobante: 'Factura / Boleta / Nota de venta / Recibo', ruc: 'RUC del proveedor', dni: 'DNI', emite_guia: 'Guía', contacto: 'Nombre del proveedor', telefono: 'Teléfono', direccion: 'Dirección fiscal', forma_pedido: 'Medio de pedido', activo: 'Activo' }} />
          <LinkButton href="/proveedores/nuevo"><Plus className="size-4" /> Nuevo proveedor</LinkButton>
        </>} />


      <FilterBar>
        <FilterField label="Nombre" className="min-w-64"><input name="q" defaultValue={q} placeholder="Empresa o nombre del proveedor" className="field" /></FilterField>
        <FilterField label="Comprobante que emite"><Select name="comprobante" options={[...COMPROBANTES, { id: 'sin', nombre: 'Sin comprobante' }]} defaultValue={comprobante} placeholder="Todos" /></FilterField>
        <FilterField label="Guía de remisión"><Select name="guia" options={[{ id: 'si', nombre: 'Emite guía' }, { id: 'no', nombre: 'No emite guía' }]} defaultValue={guia} placeholder="Todos" /></FilterField>
      </FilterBar>
      <Section icon={Building2} title="Lista de proveedores" bodyClassName="p-0" stats={[{ label: 'Registros', value: count ?? 0 }]}>
        {data?.length ? (
          <>
            <TablaProveedores filas={data as unknown as FilaProveedor[]} desde={from} />
            <Pagination total={count ?? 0} />
          </>
        ) : <EmptyState title="Sin proveedores" />}
      </Section>
    </>
  )
}
