import { Store } from 'lucide-react'
import { cantidadDe, claveItem, type ItemPedido } from '@/lib/pedidos'
import { fmtInt } from '@/lib/format'
import { sp } from '@/lib/utils'
import { ActualizarAlVolver } from '@/components/actualizar-al-volver'
import { PrintButton } from '@/components/print-button'
import { EmptyState, PageHeader, Section } from '@/components/ui'
import { ChipsPedido, EstadoPedidoBadge, pedidoElegido } from '../datos'

export const metadata = { title: 'Repartir' }

/** Producción: cuánto pidió cada área, para separar lo que llegó. */
export default async function RepartirPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { pedido, pedidos, items } = await pedidoElegido(sp(await searchParams, 'p'))
  const areas = new Map<string, { item: ItemPedido; cantidad: number }[]>()
  for (const item of items) for (const a of item.areas) areas.set(a.area, [...(areas.get(a.area) ?? []), { item, cantidad: a.cantidad }])

  return (
    <>
      <ActualizarAlVolver />
      <PageHeader title="Repartir" description={<EstadoPedidoBadge pedido={pedido} />} actions={items.length > 0 ? <PrintButton /> : undefined} />
      <ChipsPedido pedidos={pedidos} actual={pedido.id} ruta="/pedidos/repartir" />
      {areas.size ? (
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
      ) : <Section title="Sin pedidos"><EmptyState title="Todavía nadie ha pedido nada" /></Section>}
    </>
  )
}

/** Si llegó distinto a lo pedido, se avisa: hay que repartir otra cantidad. */
function Diferencia({ item: i }: { item: ItemPedido }) {
  if (i.ingreso === null || (i.ingreso === i.pedido && i.ingreso_unidad === i.unidad)) return null
  if (i.ingreso === 0) return <span className="block text-xs font-semibold text-brand-700">No llegó</span>
  return <span className="block text-xs font-semibold text-amber-700">Llegó en total {cantidadDe(i.ingreso, i.ingreso_unidad!)} de {cantidadDe(i.pedido, i.unidad)}</span>
}
