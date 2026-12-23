'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { fmtDate, fmtInt } from '@/lib/format'
import { codigoCompra, type EstadoPedido } from '@/lib/pedidos'
import { Badge, Table, Td, Th } from '@/components/ui'
import { EstadoCompra } from '../compras'

export type CompraCerrada = { id: string; numero: number; fecha: string; estado: EstadoPedido; productos: number; sin_precio: number; por_verificar: number }

/** Las compras cerradas; se abre el detalle (`ruta`/id) tocando cualquier parte de la fila. Compras ve los precios que faltan; Producción, lo que falta verificar. */
export function TablaCompras({ compras, ruta, precios }: { compras: CompraCerrada[]; ruta: string; precios?: boolean }) {
  const router = useRouter()
  return (
    <Table>
      <thead><tr><Th>N°</Th><Th>Día de compra</Th><Th>Estado</Th><Th right>Productos</Th><Th right>{precios ? 'Sin precio' : 'Por verificar'}</Th></tr></thead>
      <tbody>{compras.map((c) => {
        const faltan = precios ? c.sin_precio : c.por_verificar
        return (
          <tr key={c.id} onClick={() => router.push(`${ruta}/${c.id}`)} className="cursor-pointer hover:bg-canvas/60">
            <Td className="py-3"><Link href={`${ruta}/${c.id}`} onClick={(e) => e.stopPropagation()} className="enlace whitespace-nowrap">{codigoCompra(c.numero)}</Link></Td>
            <Td className="tabular">{fmtDate(c.fecha)}</Td>
            <Td className="whitespace-nowrap">{precios ? <EstadoCompra faltan={faltan} />
              : c.estado === 'conforme' ? <Badge tone="green">Conforme</Badge> : <Badge tone="amber">{faltan ? 'Por verificar' : 'Falta conformidad'}</Badge>}</Td>
            <Td right>{fmtInt(c.productos)}</Td>
            <Td right>{faltan ? fmtInt(faltan) : '—'}</Td>
          </tr>
        )
      })}</tbody>
    </Table>
  )
}
