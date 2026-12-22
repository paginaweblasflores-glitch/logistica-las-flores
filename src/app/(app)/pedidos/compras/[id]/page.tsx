import { notFound } from 'next/navigation'
import { fmtDate } from '@/lib/format'
import { sp } from '@/lib/utils'
import { ActualizarAlVolver } from '@/components/actualizar-al-volver'
import { PrintButton } from '@/components/print-button'
import { PageHeader } from '@/components/ui'
import { HojaDeCompra, PreciosDeCompra } from '../../compras'
import { EstadoPedidoBadge, pedidoElegido } from '../../datos'

export const metadata = { title: 'Compra' }

/** Una compra cerrada: se ponen los precios y se imprime la hoja para el mercado. */
export default async function CompraPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const datos = await pedidoElegido(id)
  // si el número no existe, la base entrega el pedido abierto
  if (datos.pedido.id !== id || datos.pedido.estado === 'abierto') notFound()
  return (
    <>
      <ActualizarAlVolver />
      <PageHeader title={`Compra N° ${datos.pedido.numero} · ${fmtDate(datos.pedido.fecha)}`} description={<EstadoPedidoBadge pedido={datos.pedido} />}
        back={{ href: '/pedidos/compras', label: 'Historial' }} actions={<PrintButton label="Imprimir lista" alAbrir={sp(query, 'imprimir') === '1'} />} />
      <PreciosDeCompra datos={datos} />
      <HojaDeCompra datos={datos} />
    </>
  )
}
