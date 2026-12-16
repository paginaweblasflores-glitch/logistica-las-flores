import Link from 'next/link'
import { Building2, Pencil, Plus, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { fmtDate } from '@/lib/format'
import { sp } from '@/lib/utils'
import { paginar } from '@/lib/paginacion'
import { PageHeader, Section, Table, Th, Td, FilterBar, FilterField, Pagination, EmptyState, LinkButton, Badge } from '@/components/ui'
import { Select } from '@/components/select'
import { ExportButton } from '@/components/export-button'
import { COMPROBANTES, etiquetaComprobante } from '@/lib/proveedor-tipo'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { eliminarProveedor } from './actions'
import { getPanel } from '@/lib/session'

export const metadata = { title: 'Proveedores' }

export default async function ProveedoresPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams
  const [supabase, panel] = await Promise.all([createClient(), getPanel()])
  const { from, to } = paginar(params)
  const q = sp(params, 'q'), comprobante = sp(params, 'comprobante')

  let query = supabase.from('proveedor')
    .select('id, ruc, dni, razon_social, subcategoria, contacto, telefono, comprobante, emite_guia, es_transportista, activo, fecha_registro', { count: 'exact' })
  // solo los activos (los eliminados con historial quedan inactivos)
  query = query.eq('activo', true)
  if (q) { const s = q.replace(/[,()]/g, ' '); query = query.or(`razon_social.ilike.%${s}%,nombre_comercial.ilike.%${s}%,contacto.ilike.%${s}%`) }
  if (comprobante === 'sin') query = query.is('comprobante', null)
  else if (comprobante) query = query.eq('comprobante', comprobante)
  // los proveedores nuevos de cada mes están en Reportes
  const { data, count } = await query.order('razon_social').range(from, to)

  type Row = { id: string; ruc: string | null; dni: string | null; razon_social: string; subcategoria: string | null; contacto: string | null; telefono: string | null
    comprobante: string | null; emite_guia: boolean; es_transportista: boolean; activo: boolean; fecha_registro: string }
  // la contadora solo consulta
  const edita = panel !== 'contabilidad'
  const lineas = (t: string | null) => (t ? t.split(' / ').map((x) => <span key={x} className="block">{x}</span>) : '—')

  return (
    <>
      <PageHeader title="Proveedores"
        actions={<>
          <ExportButton filename="proveedores" table="proveedor" order="razon_social"
            columns={{ fecha_registro: 'Fecha', razon_social: 'Empresa / proveedor', subcategoria: 'Descripción del producto', comprobante: 'Factura / Boleta / Nota de venta / Recibo', ruc: 'RUC del proveedor', emite_guia: 'Guía', contacto: 'Nombre del proveedor', telefono: 'Teléfono', activo: 'Activo' }} />
          {edita && <LinkButton href="/proveedores/nuevo"><Plus className="size-4" /> Nuevo proveedor</LinkButton>}
        </>} />


      <FilterBar>
        <FilterField label="Nombre" className="min-w-64"><input name="q" defaultValue={q} placeholder="Empresa o nombre del proveedor" className="field" /></FilterField>
        <FilterField label="Comprobante que emite"><Select name="comprobante" options={[...COMPROBANTES, { id: 'sin', nombre: 'Sin comprobante' }]} defaultValue={comprobante} placeholder="Todos" /></FilterField>
      </FilterBar>
      <Section icon={Building2} title="Directorio" bodyClassName="p-0" stats={[{ label: 'Registros', value: count ?? 0 }]}>
        {data?.length ? (
          <>
            <Table>
              <thead><tr><Th>N°</Th><Th>Fecha</Th><Th>Empresa / proveedor</Th><Th>Descripción del producto</Th><Th>Comprobante</Th><Th>RUC</Th><Th>Guía</Th>
                <Th>Nombre del proveedor</Th><Th>Teléfono</Th>{edita && <Th />}</tr></thead>
              <tbody>
                {(data as unknown as Row[]).map((p, i) => (
                  <tr key={p.id} className="align-top hover:bg-canvas/60">
                    <Td className="text-xs text-muted tabular">{from + i + 1}</Td>
                    <Td className="text-xs whitespace-nowrap tabular">{fmtDate(p.fecha_registro)}</Td>
                    <Td><Link href={`/proveedores/${p.id}`} className="font-semibold hover:text-brand-600">{p.razon_social}</Link>
                      {!p.activo && <Badge className="ml-1">Inactivo</Badge>}{p.es_transportista && <Badge tone="blue" className="ml-1">Transporte</Badge>}</Td>
                    <Td className="text-xs">{p.subcategoria ?? '—'}</Td>
                    <Td className="text-xs whitespace-nowrap">{etiquetaComprobante(p.comprobante) ?? '—'}</Td>
                    <Td className="text-xs tabular">{p.ruc ?? (p.dni ? `DNI ${p.dni}` : '—')}</Td>
                    <Td className="text-xs">{p.emite_guia ? 'Guía' : '—'}</Td>
                    <Td className="text-xs">{lineas(p.contacto)}</Td>
                    <Td className="text-xs whitespace-nowrap tabular">{lineas(p.telefono)}</Td>
                    {edita && (
                      <Td className="whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <LinkButton href={`/proveedores/${p.id}`} variant="ghost" size="sm" className="px-2"><Pencil className="size-4" /><span className="sr-only">Editar</span></LinkButton>
                          <ActionForm action={eliminarProveedor}><input type="hidden" name="id" value={p.id} />
                            <SubmitButton variant="ghost" size="sm" className="px-2 text-brand-700" confirm={`¿Eliminar a ${p.razon_social}? Si ya tiene compras o cotizaciones no se borra: queda inactivo para conservar su historial.`}>
                              <Trash2 className="size-4" /><span className="sr-only">Eliminar</span></SubmitButton></ActionForm>
                        </div>
                      </Td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination total={count ?? 0} />
          </>
        ) : <EmptyState title="Sin proveedores" />}
      </Section>
    </>
  )
}
