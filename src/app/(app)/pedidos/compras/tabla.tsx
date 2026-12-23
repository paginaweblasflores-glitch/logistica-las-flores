'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { fmtDate, fmtInt } from '@/lib/format'
import { codigoCompra } from '@/lib/pedidos'
import { Table, Td, Th } from '@/components/ui'
import { EstadoCompra } from '../compras'

export type CompraHistorial = { id: string; numero: number; fecha: string; productos: number; sin_precio: number }

/** Se abre el detalle tocando cualquier parte de la fila. */
export function TablaCompras({ compras }: { compras: CompraHistorial[] }) {
  const router = useRouter()
  return (
    <Table>
      <thead><tr><Th>N°</Th><Th>Día de compra</Th><Th>Estado</Th><Th right>Productos</Th><Th right>Sin precio</Th></tr></thead>
      <tbody>{compras.map((c) => (
        <tr key={c.id} onClick={() => router.push(`/pedidos/compras/${c.id}`)} className="cursor-pointer hover:bg-canvas/60">
          <Td className="py-3"><Link href={`/pedidos/compras/${c.id}`} onClick={(e) => e.stopPropagation()} className="enlace whitespace-nowrap">{codigoCompra(c.numero)}</Link></Td>
          <Td className="tabular">{fmtDate(c.fecha)}</Td>
          <Td className="whitespace-nowrap"><EstadoCompra faltan={c.sin_precio} /></Td>
          <Td right>{fmtInt(c.productos)}</Td>
          <Td right>{c.sin_precio ? fmtInt(c.sin_precio) : '—'}</Td>
        </tr>
      ))}</tbody>
    </Table>
  )
}
