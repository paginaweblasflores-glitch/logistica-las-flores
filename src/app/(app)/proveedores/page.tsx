import Link from 'next/link'
import { Building2, Pencil, Plus, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getCiudades } from '@/lib/queries'
import { fmtDate } from '@/lib/format'
import { sp } from '@/lib/utils'
import { paginar } from '@/lib/paginacion'
import { PageHeader, Section, Table, Th, Td, FilterBar, FilterField, Pagination, EmptyState, LinkButton, Badge } from '@/components/ui'
import { Select } from '@/components/select'
import { ExportButton } from '@/components/export-button'
import { TIPOS_PROVEEDOR, etiquetaComprobante } from '@/lib/proveedor-tipo'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { eliminarProveedor } from './actions'
import { getPanel } from '@/lib/session'

export const metadata = { title: 'Proveedores' }

export default async function ProveedoresPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams
  // la lista de ciudades (filtro) y el cliente al mismo tiempo
  const [supabase, ciudades, panel] = await Promise.all([createClient(), getCiudades(), getPanel()])
  const { from, to } = paginar(params)
  const q = sp(params, 'q'), ciudad = sp(params, 'ciudad'), estado = sp(params, 'estado', 'activos'), tipo = sp(params, 'tipo')

  let query = supabase.from('proveedor')
    .select('id, ruc, dni, razon_social, subcategoria, contacto, telefono, comprobante, emite_guia, es_transportista, activo, fecha_registro', { count: 'exact' })
  if (q) { const s = q.replace(/[,()]/g, ' '); query = query.or(`razon_social.ilike.%${s}%,nombre_comercial.ilike.%${s}%,subcategoria.ilike.%${s}%,ruc.ilike.%${s}%`) }
  if (ciudad) query = query.eq('ciudad_id', ciudad)
  if (tipo) query = query.eq('tipo', tipo)
  if (estado === 'activos') query = query.eq('activo', true)
  if (estado === 'inactivos') query = query.eq('activo', false)
  if (estado === 'transportistas') query = query.eq('es_transportista', true)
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
        <FilterField label="Buscar" className="min-w-64"><input name="q" defaultValue={q} placeholder="Nombre, rubro o RUC" className="field" /></FilterField>
        <FilterField label="Tipo"><Select name="tipo" options={TIPOS_PROVEEDOR.map((t) => ({ id: t.id, nombre: t.nombre }))} defaultValue={tipo} placeholder="Todos" /></FilterField>
        <FilterField label="Ciudad"><Select name="ciudad" options={ciudades} defaultValue={ciudad} placeholder="Todas" /></FilterField>
        <FilterField label="Mostrar"><Select name="estado" defaultValue={estado} options={[{ id: 'activos', nombre: 'Activos' }, { id: 'inactivos', nombre: 'Inactivos' }, { id: 'transportistas', nombre: 'Transportistas' }, { id: 'todos', nombre: 'Todos' }]} /></FilterField>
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
                          <LinkButton href={`/proveedores/${p.id}`} variant="ghost" size="sm" aria-label={`Editar ${p.razon_social}`}><Pencil className="size-3.5" /> Editar</LinkButton>
                          <ActionForm action={eliminarProveedor}><input type="hidden" name="id" value={p.id} />
                            <SubmitButton variant="ghost" size="sm" className="text-brand-700" confirm={`¿Eliminar a ${p.razon_social}? Si ya tiene compras o cotizaciones no se borra: queda inactivo para conservar su historial.`}>
                              <Trash2 className="size-3.5" /> Eliminar</SubmitButton></ActionForm>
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
