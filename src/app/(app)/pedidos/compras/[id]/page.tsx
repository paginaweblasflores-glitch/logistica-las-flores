import { hoyLima } from '@/lib/format'
import { claveBorrador } from '@/lib/session'
import { ActualizarAlVolver } from '@/components/actualizar-al-volver'
import { HojaDeCompra, PreciosDeCompra } from '../../compras'
import { compraCerrada } from '../../datos'

export const metadata = { title: 'Compra' }

/** Una compra cerrada: se pone lo que se pagó por cada producto y se puede volver a imprimir. */
export default async function CompraPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [datos, borrador] = await Promise.all([compraCerrada(id), claveBorrador('precios', id)])
  return (
    <>
      <ActualizarAlVolver />
      <PreciosDeCompra datos={datos} borrador={borrador} />
      <HojaDeCompra datos={datos} hoy={hoyLima()} />
    </>
  )
}
