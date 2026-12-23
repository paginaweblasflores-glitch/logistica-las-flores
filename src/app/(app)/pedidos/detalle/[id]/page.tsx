import { notFound } from 'next/navigation'
import { getPanel } from '@/lib/session'
import { fmtDate } from '@/lib/format'
import { codigoCompra, precioUnitario } from '@/lib/pedidos'
import { ActualizarAlVolver } from '@/components/actualizar-al-volver'
import { PrintButton } from '@/components/print-button'
import { ReportExport } from '@/components/report-export'
import { PageHeader } from '@/components/ui'
import { EstadoPedidoBadge, leerPedido } from '../../datos'
import { porAreas, ProductosDeCompra } from '../productos'

export const metadata = { title: 'Compra de verduras' }

/** Contabilidad y Logística: una compra con todos sus productos (la base no entrega a Contabilidad lo que aún no está conforme). */
export default async function DetalleCompraPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, panel] = await Promise.all([params, getPanel()])
  const datos = await leerPedido(id)
  if (!datos) notFound()
  const { pedido, items } = datos
  const codigo = codigoCompra(pedido.numero), areas = panel === 'logistica'
  return (
    <>
      <ActualizarAlVolver />
      <PageHeader title={pedido.fecha ? `Compra ${codigo} · ${fmtDate(pedido.fecha)}` : `Pedido ${codigo}`} description={<EstadoPedidoBadge pedido={pedido} />}
        back={{ href: '/pedidos', label: areas ? 'Compras de verduras' : 'Compras diarias' }}
        actions={<><ReportExport archivo={`Verduras_${codigo}`} hojas={[{ nombre: codigo, filas: items.map((i) => ({
          Producto: i.nombre, ...(areas ? { 'Áreas': porAreas(i) } : {}), Pedido: i.pedido, Unidad: i.unidad, Recibido: i.ingreso,
          ...(areas ? { 'Precio unitario (S/)': precioUnitario(i), 'Total (S/)': i.total } : { 'Precio pagado (S/)': i.total }), 'Observación': i.observacion })) }]} />
          {areas && <PrintButton />}</>} />
      <ProductosDeCompra items={items} areas={areas} />
    </>
  )
}
