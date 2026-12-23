import { Store } from 'lucide-react'
import { cantidadDe, claveItem, codigoCompra, type ItemPedido } from '@/lib/pedidos'
import { fmtDate, fmtInt } from '@/lib/format'
import { ActualizarAlVolver } from '@/components/actualizar-al-volver'
import { PrintButton } from '@/components/print-button'
import { PageHeader, Section } from '@/components/ui'
import { compraCerrada, EstadoPedidoBadge } from '../../datos'

export const metadata = { title: 'Repartir' }

/** Producción: cuánto pidió cada área, para separar lo que llegó. */
export default async function RepartirCompraPage({ params }: { params: Promise<{ id: string }> }) {
  const { pedido, items } = await compraCerrada((await params).id)
  const areas = new Map<string, { item: ItemPedido; cantidad: number }[]>()
  for (const item of items) for (const a of item.areas) areas.set(a.area, [...(areas.get(a.area) ?? []), { item, cantidad: a.cantidad }])

  return (
    <>
      <ActualizarAlVolver />
      <PageHeader title={`Repartir ${codigoCompra(pedido.numero)} · ${fmtDate(pedido.fecha)}`} description={<EstadoPedidoBadge pedido={pedido} />}
        back={{ href: `/pedidos/verificar/${pedido.id}`, label: `Verificar ${codigoCompra(pedido.numero)}` }} actions={<PrintButton />} />
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[...areas].sort(([a], [b]) => a.localeCompare(b, 'es')).map(([area, lineas]) => (
          <Section key={area} icon={Store} title={area} stats={[{ label: 'Productos', value: fmtInt(lineas.length) }]} bodyClassName="p-0" className="break-inside-avoid">
            <ul className="divide-y divide-line">
              {lineas.map(({ item, cantidad }) => (
                <li key={claveItem(item)} className="px-5 py-2.5">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold">{item.nombre}</span><b className="text-base whitespace-nowrap tabular">{cantidadDe(cantidad, item.unidad)}</b>
                  </span>
                  <Diferencia item={item} />
                </li>
              ))}
            </ul>
          </Section>
        ))}
      </div>
    </>
  )
}

/** Si llegó distinto a lo pedido, se avisa: hay que repartir otra cantidad. */
function Diferencia({ item: i }: { item: ItemPedido }) {
  if (i.ingreso === null || (i.ingreso === i.pedido && i.ingreso_unidad === i.unidad)) return null
  if (i.ingreso === 0) return <span className="block text-xs font-semibold text-brand-700">No llegó</span>
  return <span className="block text-xs font-semibold text-amber-700">Llegó en total {cantidadDe(i.ingreso, i.ingreso_unidad!)} de {cantidadDe(i.pedido, i.unidad)}</span>
}
