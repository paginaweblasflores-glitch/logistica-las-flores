import { Table2 } from 'lucide-react'
import { cantidadDe, claveItem, sumaTotal, type ItemPedido } from '@/lib/pedidos'
import { fmtInt, fmtSoles } from '@/lib/format'
import { Section, Table, Td, Th } from '@/components/ui'
import { Llego } from '../compras'

export const porAreas = (i: ItemPedido) => i.areas.map((a) => `${a.area} ${cantidadDe(a.cantidad, i.unidad)}`).join(' · ')

/** Lo pedido, lo recibido y lo pagado de una compra (solo lectura). Las áreas, solo para Logística. */
export function ProductosDeCompra({ items, areas }: { items: ItemPedido[]; areas: boolean }) {
  return (
    <Section icon={Table2} title="Productos" bodyClassName="p-0" stats={[{ label: 'Productos', value: fmtInt(items.length) }, { label: 'Total', value: fmtSoles(sumaTotal(items)) }]}>
      <Table>
        <thead><tr><Th>Producto</Th>{areas && <Th>Áreas</Th>}<Th right>Pedido</Th><Th right>Recibido</Th><Th right>Precio pagado</Th><Th>Observación</Th></tr></thead>
        <tbody>
          {items.map((i) => (
            <tr key={claveItem(i)}>
              <Td className="font-semibold">{i.nombre}</Td>
              {areas && <Td className="min-w-44 text-xs">{porAreas(i)}</Td>}
              <Td right className="whitespace-nowrap">{cantidadDe(i.pedido, i.unidad)}</Td>
              <Td right className="whitespace-nowrap"><Llego i={i} /></Td>
              <Td right className="whitespace-nowrap">{fmtSoles(i.total)}</Td>
              <Td className="text-xs">{i.observacion}</Td>
            </tr>
          ))}
          <tr className="bg-sand"><Td className="font-bold" colSpan={areas ? 4 : 3}>Total</Td><Td right className="text-base font-bold whitespace-nowrap">{fmtSoles(sumaTotal(items))}</Td><Td /></tr>
        </tbody>
      </Table>
    </Section>
  )
}
