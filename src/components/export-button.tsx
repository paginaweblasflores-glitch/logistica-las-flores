'use client'

import { useState } from 'react'
import { Download, LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { btnClass } from '@/components/ui'
import { inicioDiaLima, finDiaLima } from '@/lib/format'

/**
 * Exporta una vista/tabla a Excel (.xlsx) respetando filtros de igualdad y rango de fechas.
 * Descarga en páginas de 1 000 filas para soportar grandes volúmenes.
 */
export function ExportButton({ filename, table, rpc, columns: todas, opcionales = [], filters = {}, dateColumn, desde, hasta, order, desc = false, pie, label = 'Excel', fechaPrimero = false, mayusculas = false, rojo }: {
  /** todo el texto (encabezados y datos) en MAYÚSCULAS */
  mayusculas?: boolean
  /** filas en rojo: las de stock en 0 o en/bajo su mínimo (`stock` y `minimo` = sus columnas) */
  rojo?: { stock: string; minimo?: string }
  /** el nombre empieza con el día de la descarga y el mes («08-12-2026_Diciembre_<filename>.xlsx»); si no, la fecha va al final */
  fechaPrimero?: boolean
  /** columnas que se omiten si en TODAS las filas están vacías o en cero (si una sola tiene dato, salen completas) */
  opcionales?: string[]
  /** en lugar de una vista: una función de la base que ya devuelve las filas armadas (reportes con cálculos) */
  rpc?: { fn: string; args: Record<string, unknown> }
  /** lo más reciente primero (como en pantalla) */
  desc?: boolean
  /** filas de resumen al final, separadas por una fila vacía (p. ej. [['Stock total', '5 sacos']]) */
  pie?: [string, string | number][]
  label?: string
  filename: string
  table?: string
  columns: Record<string, string>
  /** un valor: igual a; una lista: cualquiera de esos valores */
  filters?: Record<string, string | string[] | null | undefined>
  dateColumn?: string
  desde?: string
  hasta?: string
  order?: string
}) {
  const [busy, setBusy] = useState(false)

  async function exportar() {
    setBusy(true)
    try {
      const supabase = createClient()
      const rows: Record<string, unknown>[] = []
      if (rpc) {
        const { data, error } = await supabase.rpc(rpc.fn, rpc.args)
        if (error) throw error
        rows.push(...((data ?? []) as Record<string, unknown>[]))
      }
      for (let from = 0; !rpc && table; from += 1000) {
        let q = supabase.from(table).select(Object.keys(todas).join(','))
        for (const [k, v] of Object.entries(filters)) {
          if (Array.isArray(v)) q = q.in(k, v)
          else if (v) q = q.eq(k, v)
        }
        if (dateColumn && desde) q = q.gte(dateColumn, inicioDiaLima(desde))
        if (dateColumn && hasta) q = q.lte(dateColumn, finDiaLima(hasta))
        if (order) q = q.order(order, { ascending: !desc })
        const { data, error } = await q.range(from, from + 999)
        if (error) throw error
        rows.push(...((data ?? []) as unknown as Record<string, unknown>[]))
        if (!data || data.length < 1000 || rows.length > 200_000) break
      }
      // columnas opcionales sin ningún dato (todas vacías o en cero): no van en el Excel
      const vacia = (v: unknown) => v === null || v === undefined || v === '' || Number(v) === 0
      const columns = Object.fromEntries(Object.entries(todas).filter(([k]) => !opcionales.includes(k) || rows.some((r) => !vacia(r[k]))))
      // solo las cantidades pasan a número: los códigos y documentos quedan como texto («00123» no se vuelve 123)
      const esCodigo = (k: string, label: string) => /codigo|cod|cód|nro|numero|n°|documento|guia|guía|ruc|serie|placa|telefono/i.test(`${k} ${label}`)
      // montos en soles: con 2 decimales (el costo promedio es un cálculo: 2 ÷ 3 = 0.6667 → 0.67)
      const esDinero = (k: string, label: string) => /precio|costo|valor|importe|total|monto|ahorro|sobrecosto|flete|transporte|igv|subtotal|soles|s\//i.test(`${k} ${label}`)
        && !/cant|stock|[íi]tems|productos|unidades|%|pct|horas|d[íi]as/i.test(`${k} ${label}`)
      const dinero = new Set(Object.entries(columns).filter(([k, l]) => esDinero(k, l)).map(([k]) => k))
      const may = (t: string) => (mayusculas ? t.toLocaleUpperCase('es-PE') : t)
      const filas = rows.map((r) => Object.fromEntries(Object.entries(columns).map(([k, label]) => {
        const v = r[k]
        const numero = typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) && !esCodigo(k, label)
          && !/^-?0\d/.test(v) && v.replace(/[-.]/g, '').length <= 15
        const n = typeof v === 'number' ? v : numero ? Number(v) : null
        return [may(label), n !== null && dinero.has(k) ? Math.round(n * 100) / 100 : n ?? (typeof v === 'string' ? may(v) : v)]
      })))
      const nombre = fechaPrimero ? `${conFechaDelDia(filename)}.xlsx` : `${filename}_${new Date().toISOString().slice(0, 10)}.xlsx`
      if (rojo) {
        // con color (exceljs): agotados y en/bajo el mínimo en rojo
        const bajo = (r: Record<string, unknown>) => {
          const st = Number(r[rojo.stock] ?? 0), min = rojo.minimo ? Number(r[rojo.minimo] ?? 0) : 0
          return st <= 0 || (min > 0 && st <= min)
        }
        await descargarConColor(filename, nombre, Object.keys(columns).map((k) => ({ titulo: may(columns[k]), dinero: dinero.has(k) })),
          filas.map((f, i) => ({ valores: Object.values(f), rojo: bajo(rows[i]) })), (pie ?? []).map(([a, b]) => [may(a), typeof b === 'string' ? may(b) : b]))
        toast.success(`${rows.length.toLocaleString('es-PE')} filas exportadas`)
        return
      }
      const XLSX = await import('xlsx')
      const sheet = XLSX.utils.json_to_sheet(filas)
      // y se ven siempre con 2 decimales en Excel (36 → 36.00)
      Object.keys(columns).forEach((k, c) => {
        if (!dinero.has(k)) return
        for (let f = 1; f <= rows.length; f++) {
          const celda = sheet[XLSX.utils.encode_cell({ r: f, c })]
          if (celda && celda.t === 'n') celda.z = '#,##0.00'
        }
      })
      if (pie?.length) XLSX.utils.sheet_add_aoa(sheet, [[], ...pie], { origin: -1 })
      sheet['!cols'] = Object.values(columns).map((c) => ({ wch: Math.max(12, c.length + 4) }))
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, sheet, filename.slice(0, 31))
      XLSX.writeFile(wb, nombre)
      toast.success(`${rows.length.toLocaleString('es-PE')} filas exportadas`)
    } catch (e) {
      toast.error(`No se pudo exportar: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button onClick={exportar} disabled={busy} className={btnClass('outline')}>
      {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />} {label}
    </button>
  )
}

/** Excel con formato (exceljs): encabezado en negrita, soles con 2 decimales y las filas marcadas en rojo */
async function descargarConColor(hoja: string, archivo: string, cols: { titulo: string; dinero: boolean }[],
  filas: { valores: unknown[]; rojo: boolean }[], pie: [string, string | number][]) {
  const ExcelJS = (await import('exceljs')).default
  const libro = new ExcelJS.Workbook()
  const ws = libro.addWorksheet(hoja.slice(0, 31))
  ws.columns = cols.map((c) => ({ header: c.titulo, width: Math.max(12, c.titulo.length + 4) }))
  ws.getRow(1).font = { bold: true }
  for (const f of filas) {
    const fila = ws.addRow(f.valores)
    if (f.rojo) fila.font = { color: { argb: 'FFC00000' }, bold: true }
  }
  cols.forEach((c, i) => { if (c.dinero) ws.getColumn(i + 1).numFmt = '#,##0.00' })
  if (pie.length) { ws.addRow([]); pie.forEach((p) => ws.addRow(p)) }
  const datos = await libro.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([datos], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: archivo })
  a.click()
  URL.revokeObjectURL(url)
}

/** «08-12-2026_Diciembre_Las Flores»: el día de la descarga (hora de Lima), el mes y el nombre */
function conFechaDelDia(nombre: string) {
  const ahora = new Date()
  const dia = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', day: '2-digit', month: '2-digit', year: 'numeric' }).format(ahora).replaceAll('/', '-')
  const mes = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', month: 'long' }).format(ahora)
  return `${dia}_${mes.charAt(0).toUpperCase()}${mes.slice(1)}_${nombre}`
}
