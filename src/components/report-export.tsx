'use client'

import { useState } from 'react'
import { FileSpreadsheet, LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { btnClass } from '@/components/ui'

export type Hoja = { nombre: string; filas: Record<string, string | number | null>[] }

/** Descarga un libro Excel con varias hojas: ya calculadas, o una función que las arma al descargar */
export function ReportExport({ archivo, hojas, etiqueta = 'Descargar reporte Excel' }: { archivo: string; hojas: Hoja[] | (() => Promise<Hoja[]>); etiqueta?: string }) {
  const [busy, setBusy] = useState(false)
  return (
    <button className={btnClass('outline')} disabled={busy} onClick={async () => {
      setBusy(true)
      // si algo falla (sin internet para cargar el lector de Excel, error al armar el libro), el botón vuelve a quedar disponible
      try {
        const XLSX = await import('xlsx')
        const wb = XLSX.utils.book_new()
        for (const h of typeof hojas === 'function' ? await hojas() : hojas) {
          const ws = XLSX.utils.json_to_sheet(h.filas)
          ws['!cols'] = Object.keys(h.filas[0] ?? {}).map((k) => ({ wch: Math.min(48, Math.max(12, k.length + 3, ...h.filas.map((f) => String(f[k] ?? '').length + 1))) }))
          XLSX.utils.book_append_sheet(wb, ws, h.nombre.slice(0, 31))
        }
        XLSX.writeFile(wb, `${archivo}.xlsx`)
      } catch (e) {
        toast.error(`No se pudo descargar el reporte: ${(e as Error).message}`)
      } finally {
        setBusy(false)
      }
    }}>
      {busy ? <LoaderCircle className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4" />} {etiqueta}
    </button>
  )
}
