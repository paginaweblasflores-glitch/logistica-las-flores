import { notFound } from 'next/navigation'
import { hoyLima } from '@/lib/format'
import { ActualizarAlVolver } from '@/components/actualizar-al-volver'
import { HojaDeCompra, PreciosDeCompra } from '../../compras'
import { pedidoElegido } from '../../datos'

export const metadata = { title: 'Compra' }

/** Una compra cerrada: se pone lo que se pagó por cada producto y se puede volver a imprimir. */
export default async function CompraPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const datos = await pedidoElegido(id)
  // si el número no existe, la base entrega el pedido abierto
  if (datos.pedido.id !== id || datos.pedido.estado === 'abierto') notFound()
  return (
    <>
      <ActualizarAlVolver />
      <PreciosDeCompra datos={datos} />
      <HojaDeCompra datos={datos} hoy={hoyLima()} />
    </>
  )
}
