'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { fmtDate, fmtInt } from '@/lib/format'
import { Badge, Table, Td, Th } from '@/components/ui'

export type PedidoHistorial = { id: string; numero: number; enviado: string; fecha: string | null; abierto: boolean; productos: number }

/** Se abre el detalle tocando cualquier parte de la fila. */
export function TablaHistorial({ pedidos }: { pedidos: PedidoHistorial[] }) {
  const router = useRouter()
  return (
    <Table>
      <thead><tr><Th>N°</Th><Th>Fecha</Th><Th right>Productos</Th><Th>Estado</Th></tr></thead>
      <tbody>{pedidos.map((p) => (
        <tr key={p.id} onClick={() => router.push(`/pedidos/historial/${p.id}`)} className="cursor-pointer hover:bg-canvas/60">
          <Td className="py-3"><Link href={`/pedidos/historial/${p.id}`} onClick={(e) => e.stopPropagation()} className="enlace whitespace-nowrap">N° {p.numero}</Link></Td>
          <Td className="whitespace-nowrap tabular">{fmtDate(p.enviado, true)}{p.fecha && <span className="block text-xs text-muted">Compra {fmtDate(p.fecha)}</span>}</Td>
          <Td right>{fmtInt(p.productos)}</Td>
          <Td>{p.abierto ? <Badge tone="amber">Abierto</Badge> : <Badge tone="green">Cerrado</Badge>}</Td>
        </tr>
      ))}</tbody>
    </Table>
  )
}
