'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { fmtDate, fmtInt, fmtSoles } from '@/lib/format'
import { codigoCompra, estadoLibro, type CompraLibro } from '@/lib/pedidos'
import { Badge, Table, Td, Th } from '@/components/ui'

/** Una fila por compra; se abre el detalle tocando cualquier parte. */
export function TablaLibro({ compras }: { compras: CompraLibro[] }) {
  const router = useRouter()
  return (
    <Table>
      <thead><tr><Th>N°</Th><Th>Día de compra</Th><Th>Estado</Th><Th right>Productos</Th><Th right>Total</Th></tr></thead>
      <tbody>{compras.map((c) => {
        const estado = estadoLibro(c)
        return (
          <tr key={c.id} onClick={() => router.push(`/pedidos/detalle/${c.id}`)} className="cursor-pointer hover:bg-canvas/60">
            <Td className="py-3"><Link href={`/pedidos/detalle/${c.id}`} onClick={(e) => e.stopPropagation()} className="enlace whitespace-nowrap">{codigoCompra(c.numero)}</Link></Td>
            <Td className="tabular">{fmtDate(c.fecha)}</Td>
            <Td className="whitespace-nowrap"><Badge tone={estado.tono}>{estado.nombre}</Badge></Td>
            <Td right>{fmtInt(c.productos)}</Td>
            <Td right className="font-bold whitespace-nowrap">{fmtSoles(c.total)}</Td>
          </tr>
        )
      })}</tbody>
    </Table>
  )
}
