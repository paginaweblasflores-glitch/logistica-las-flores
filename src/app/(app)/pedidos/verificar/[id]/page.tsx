import { Split } from 'lucide-react'
import { fmtDate } from '@/lib/format'
import { codigoCompra } from '@/lib/pedidos'
import { ActualizarAlVolver } from '@/components/actualizar-al-volver'
import { LinkButton, PageHeader } from '@/components/ui'
import { compraCerrada, EstadoPedidoBadge } from '../../datos'
import { VerificarPeso } from '../../verificar'

export const metadata = { title: 'Verificar peso' }

/** Producción: lo que se recibió de una compra. Al dar la conformidad pasa a «Repartir». */
export default async function VerificarPage({ params }: { params: Promise<{ id: string }> }) {
  const datos = await compraCerrada((await params).id)
  const { numero, fecha } = datos.pedido
  return (
    <>
      <ActualizarAlVolver />
      <PageHeader title={`Verificar ${codigoCompra(numero)} · ${fmtDate(fecha)}`} description={<EstadoPedidoBadge pedido={datos.pedido} />} 
        back={{ href: '/pedidos', label: 'Verificar peso' }} actions={<LinkButton href={`/pedidos/repartir/${datos.pedido.id}`} variant="outline"><Split className="size-4" /> Repartir</LinkButton>} />
      <VerificarPeso datos={datos} />
    </>
  )
}
