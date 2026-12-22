import { notFound } from 'next/navigation'
import { ClipboardList } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { cantidadDe } from '@/lib/pedidos'
import { fmtDate, fmtInt } from '@/lib/format'
import { PageHeader, Section, Table, Td, Th } from '@/components/ui'

export const metadata = { title: 'Detalle del pedido' }

type Detalle = { area: string; numero: number; enviado: string; fecha: string | null; abierto: boolean; lineas: { nombre: string; cantidad: number; unidad: string }[] }

/** Lo que el área pidió en un pedido (solo lectura). */
export default async function DetallePedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, supabase] = await Promise.all([params, createClient()])
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { data, error } = await supabase.rpc('fn_pd_mi_pedido', { p_id: id })
  if (error) throw error
  if (!data) notFound()
  const d = data as Detalle
  return (
    <>
      <PageHeader title={`Pedido N° ${d.numero} · ${d.area}`}
        description={`Enviado ${fmtDate(d.enviado, true)}${d.fecha ? ` · Compra ${fmtDate(d.fecha)}` : ''}`} back={{ href: '/pedidos/historial', label: 'Historial' }} />
      <Section icon={ClipboardList} title="Productos" stats={[{ label: 'Productos', value: fmtInt(d.lineas.length) }]} bodyClassName="p-0">
        <Table>
          <thead><tr><Th>Producto</Th><Th right>Cantidad</Th></tr></thead>
          <tbody>{d.lineas.map((l) => (
            <tr key={`${l.nombre}|${l.unidad}`}><Td className="font-semibold">{l.nombre}</Td><Td right className="whitespace-nowrap">{cantidadDe(l.cantidad, l.unidad)}</Td></tr>
          ))}</tbody>
        </Table>
      </Section>
    </>
  )
}
