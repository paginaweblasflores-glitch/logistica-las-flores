'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { fmtDate, fmtInt, fmtSoles } from '@/lib/format'
import type { EstadoPedido } from '@/lib/pedidos'
import { Badge, Table, Td, Th } from '@/components/ui'

export type CompraHistorial = { id: string; numero: number; fecha: string; estado: EstadoPedido; productos: number; sin_precio: number; total: number | null }

/** Se abre el detalle tocando cualquier parte de la fila. */
export function TablaCompras({ compras }: { compras: CompraHistorial[] }) {
  const router = useRouter()
  return (
    <Table>
      <thead><tr><Th>N°</Th><Th>Día de compra</Th><Th>Estado</Th><Th right>Productos</Th><Th right>Sin precio</Th><Th right>Total</Th></tr></thead>
      <tbody>{compras.map((c) => (
        <tr key={c.id} onClick={() => router.push(`/pedidos/compras/${c.id}`)} className="cursor-pointer hover:bg-canvas/60">
          <Td className="py-3"><Link href={`/pedidos/compras/${c.id}`} onClick={(e) => e.stopPropagation()} className="enlace whitespace-nowrap">N° {c.numero}</Link></Td>
          <Td className="tabular">{fmtDate(c.fecha)}</Td>
          <Td>{c.sin_precio ? <Badge tone="amber">Falta precio</Badge> : c.estado === 'cerrado' ? <Badge tone="blue">Falta conformidad</Badge> : <Badge tone="green">Conforme</Badge>}</Td>
          <Td right>{fmtInt(c.productos)}</Td>
          <Td right>{c.sin_precio ? fmtInt(c.sin_precio) : '—'}</Td>
          <Td right className="font-bold whitespace-nowrap">{fmtSoles(c.total)}</Td>
        </tr>
      ))}</tbody>
    </Table>
  )
}
