import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Building2, ClipboardList, ShoppingCart, Trash2, TrendingUp } from 'lucide-react'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { eliminarProveedor } from '../actions'
import { createClient } from '@/lib/supabase/server'
import { fmtDate, fmtPct, fmtSoles } from '@/lib/format'
import { PageHeader, Section, Th, Td, EstadoBadge, Stat, LocalBadge, Badge } from '@/components/ui'
import { etiquetaComprobante } from '@/lib/proveedor-tipo'
import { ProveedorForm, type Proveedor } from '../form'
import { PagedTable } from '@/components/pager'
import { getPanel } from '@/lib/session'

export const metadata = { title: 'Proveedor' }

export default async function ProveedorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const [{ data: p }, { data: compras }, { data: precios }, { data: ofertas }, panel] = await Promise.all([
    supabase.from('proveedor').select('*').eq('id', id).maybeSingle(),
    supabase.from('v_compra_resumen').select('id, numero, fecha, local_codigo, estado, total').eq('proveedor_id', id).order('fecha', { ascending: false }).limit(100),
    supabase.from('v_trazabilidad_precios').select('id, producto_id, producto, unidad, fecha, precio, variacion_pct').eq('proveedor_id', id).order('fecha', { ascending: false }).limit(60),
    supabase.from('cotizacion_oferta').select('id, cotizacion_id').eq('proveedor_id', id),
    getPanel(),
  ])
  // la jefa contable solo consulta los datos: sin compras ni precios
  const consulta = panel === 'contabilidad'
  if (!p) notFound()
  type C = { id: string; numero: string; fecha: string; local_codigo: string; estado: string; total: number }
  type H = { id: string; producto_id: string; producto: string; unidad: string; fecha: string; precio: number; variacion_pct: number | null }
  const cs = (compras ?? []) as C[]
  const hs = (precios ?? []) as H[]
  const validas = cs.filter((c) => c.estado !== 'anulada')
  const total = validas.reduce((s, c) => s + Number(c.total), 0)
  // Cotizaciones: en cuántas participó y cuántos productos ganó (se adjudica producto por producto)
  const idsOferta = (ofertas ?? []).map((o) => o.id)
  const cotizo = new Set((ofertas ?? []).map((o) => o.cotizacion_id)).size
  const { count: ganados } = idsOferta.length
    ? await supabase.from('cotizacion_item').select('id', { count: 'exact', head: true }).in('oferta_ganadora_id', idsOferta)
    : { count: 0 }
  const datos: [string, string | null][] = [['Fecha', fmtDate(p.fecha_registro)], ['Empresa / proveedor', p.razon_social], ['Descripción del producto', p.subcategoria],
    ['Comprobante', etiquetaComprobante(p.comprobante)], ['RUC del proveedor', p.ruc], ['DNI', p.dni], ['Guía', p.emite_guia ? 'Sí' : 'No'],
    ['Nombre del proveedor', p.contacto], ['Teléfono', p.telefono], ['Dirección fiscal', p.direccion], ['Medio de pedido', p.forma_pedido]]

  return (
    <>
      <PageHeader title={p.razon_social} back={{ href: '/proveedores', label: 'Proveedores' }}
        description={p.activo ? undefined : <Badge>Inactivo</Badge>}
        actions={consulta ? undefined : <ActionForm action={eliminarProveedor}><input type="hidden" name="id" value={p.id} />
          <SubmitButton variant="danger" confirm={`¿Eliminar a ${p.razon_social}? Si ya tiene compras o cotizaciones no se borra: queda inactivo para conservar su historial.`}>
            <Trash2 className="size-4" /> Eliminar</SubmitButton></ActionForm>} />

      <Section icon={Building2} title="Datos del proveedor" className="mb-5">
        {consulta ? (
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {datos.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-medium">{v || '—'}</dd></div>)}
          </dl>
        ) : <ProveedorForm p={p as Proveedor} />}
      </Section>

      {/* el resumen y los historiales solo si el proveedor ya tiene movimiento */}
      {!consulta && (validas.length > 0 || cotizo > 0) && (
        <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Stat label="Compras" icon={ShoppingCart} value={validas.length} />
          <Stat label="Monto comprado" color="total" value={fmtSoles(total)} />
          <Stat label="Cotizaciones" icon={ClipboardList} value={cotizo} hint={cotizo ? `Ganó ${ganados ?? 0} ${ganados === 1 ? 'producto' : 'productos'}` : undefined} />
        </div>
      )}
      {!consulta && (cs.length > 0 || hs.length > 0) && (
        <div className="grid gap-5 xl:grid-cols-2">
          {cs.length > 0 && (
            <Section icon={ShoppingCart} title="Historial de compras" bodyClassName="p-0">
              <PagedTable head={<tr><Th>N°</Th><Th>Fecha</Th><Th>Negocio</Th><Th right>Total</Th><Th>Estado</Th></tr>}>{cs.map((c) => (
                <tr key={c.id}><Td><Link href={`/compras/${c.id}`} className="enlace">{c.numero}</Link></Td><Td className="tabular">{fmtDate(c.fecha)}</Td>
                  <Td><LocalBadge codigo={c.local_codigo} /></Td><Td right>{fmtSoles(c.total)}</Td><Td><EstadoBadge estado={c.estado} /></Td></tr>
              ))}</PagedTable>
            </Section>
          )}
          {hs.length > 0 && (
            <Section icon={TrendingUp} title="Historial de precios" bodyClassName="p-0">
              <PagedTable head={<tr><Th>Fecha</Th><Th>Producto</Th><Th right>Precio</Th><Th right>Var.</Th></tr>}>{hs.map((h) => (
                <tr key={h.id}><Td className="tabular">{fmtDate(h.fecha)}</Td><Td><Link href={`/precios?producto=${h.producto_id}`} className="hover:text-brand-600">{h.producto}</Link></Td>
                  <Td right className="font-semibold">{fmtSoles(h.precio)}<span className="text-xs font-normal text-muted"> /{h.unidad}</span></Td>
                  <Td right>{h.variacion_pct === null ? '—' : <Badge tone={h.variacion_pct > 0 ? 'red' : 'green'}>{fmtPct(h.variacion_pct)}</Badge>}</Td></tr>
              ))}</PagedTable>
            </Section>
          )}
        </div>
      )}
    </>
  )
}
