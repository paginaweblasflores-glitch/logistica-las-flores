import { Boxes } from 'lucide-react'
import type { Local } from '@/lib/session'
import { ExportButton } from '@/components/export-button'

/** «Stock actual» en Excel: el almacén lo descarga todos los días, por eso va primero en Reportes. */
export function StockActual({ local, almacen }: { local: Local; almacen: string | null }) {
  return (
    <div className="card no-print mb-5 flex flex-wrap items-center justify-between gap-4 px-5 py-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-full bg-brand-50 text-brand-700"><Boxes className="size-5" /></span>
        <div><p className="font-bold">Stock actual</p><p className="text-xs text-muted">La cantidad exacta de cada producto hoy</p></div>
      </div>
      <ExportButton label="Descargar stock actual" filename={local.nombre} fechaPrimero rpc={{ fn: 'fn_reporte_stock', args: { p_local: local.id, p_almacen: almacen } }}
        opcionales={['en_presentacion', 'costo_promedio', 'valor', 'minimo']} mayusculas rojo={{ stock: 'stock', minimo: 'minimo' }}
        columns={{ almacen: 'Almacén', codigo: 'Cód.', producto: 'Producto', proveedor: 'Proveedor', categoria: 'Categoría', unidad: 'Unidad', stock: 'Stock',
          en_presentacion: 'En presentación grande', costo_promedio: 'Costo promedio', valor: 'Valor', minimo: 'Mínimo', estado: 'Estado' }} />
    </div>
  )
}
