import { hoyLima } from '@/lib/format'
import { ActualizarAlVolver } from '@/components/actualizar-al-volver'
import { HojaDeCompra, PreciosDeCompra } from '../../compras'
import { compraCerrada } from '../../datos'

export const metadata = { title: 'Compra' }

/** Una compra cerrada: se pone lo que se pagó por cada producto y se puede volver a imprimir. */
export default async function CompraPage({ params }: { params: Promise<{ id: string }> }) {
  const datos = await compraCerrada((await params).id)
  return (
    <>
      <ActualizarAlVolver />
      <PreciosDeCompra datos={datos} />
      <HojaDeCompra datos={datos} hoy={hoyLima()} />
    </>
  )
}
