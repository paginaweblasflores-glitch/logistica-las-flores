'use client'

import { useState } from 'react'
import { FileDown, LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { btnClass } from '@/components/ui'
import { ReportExport, type Hoja } from '@/components/report-export'
import { colsDetalle, filaTotal, fmtValor, TITULO_DETALLE, type Columna, type Detalle, type Fila, type FiltroDetalle, type Reporte, type TipoDetalle, type Valor } from '@/lib/reporte'

export async function leerDetalle(tipo: TipoDetalle, f: FiltroDetalle, limite: number | null = null, salto = 0): Promise<Detalle> {
  const { data, error } = await createClient().rpc('fn_reporte_detalle', { p_tipo: tipo, p_local: f.local, p_almacen: f.almacen, p_desde: f.desde, p_hasta: f.hasta, p_limite: limite, p_salto: salto })
  if (error) throw new Error(error.message)
  return data as Detalle
}
const ambos = async (f: FiltroDetalle) => { const [compras, salidas] = await Promise.all([leerDetalle('compras', f), leerDetalle('salidas', f)]); return { compras, salidas } }
// en el Excel: porcentajes como 29.63 (con % en el título) y fechas como 23/12/2026
const esPct = (c: Columna) => c.f === 'pct' || c.f === 'pctSigno'
const celda = (v: Valor | undefined, c: Columna): Valor => (v === null || v === undefined || v === '' ? null : esPct(c) ? +(Number(v) * 100).toFixed(2) : c.f === 'fecha' ? fmtValor(v, 'fecha') : v)
const hoja = (nombre: string, cols: Columna[], filas: Fila[]): Hoja => {
  const total = filaTotal({ cols, filas })
  return { nombre, filas: [...filas, ...(total ? [total] : [])].map((x) => Object.fromEntries(cols.map((c) => [esPct(c) && !c.t.includes('%') ? `${c.t} %` : c.t, celda(x[c.k], c)]))) }
}
const NOMBRE_HOJA: Record<string, string> = { almacenes: 'Por almacén', serie: 'Por fecha', categorias: 'Categorías', areas: 'Áreas', proveedores: 'Proveedores', productos: 'Productos comprados', precios: 'Precios', consumidos: 'Consumo por área',
  perdidas: 'Mermas y faltantes', acabarse: 'Por acabarse', quietos: 'Sin movimiento', vencer: 'Vencimientos', requerimientos: 'Requerimientos', tipos: 'Registros', corregir: 'Falta completar',
  kardex: 'Kardex', ventas: 'Venta por carne', platos: 'Platos', motivos: 'Otras salidas', salidas: 'Detalle de salidas', conteos: 'Conteos', cuyes: 'Proveedores de cuy', rendimiento: 'Rendimiento', papa: 'Papa', carnes: 'Carnes', meses: 'Por mes', dias: 'Día por día' }

/** «Descargar PDF» y «Descargar Excel» del reporte que está en pantalla. */
export function DescargasReporte({ reporte: r, filtro, usuario }: { reporte: Reporte; /** con la lista detallada de compras y salidas del almacén */ filtro?: FiltroDetalle; usuario: string }) {
  const [ocupado, setOcupado] = useState(false)
  const [conLista, setConLista] = useState(false)
  const archivo = `${r.titulo} ${r.negocio} ${r.rango.desde} al ${r.rango.hasta}`.replace(/[\\/:*?"<>|]/g, '')
  async function pdf() {
    setOcupado(true)
    try {
      const [{ reportePDF }, detalle] = await Promise.all([import('@/lib/reporte-pdf'), conLista && filtro ? ambos(filtro) : undefined])
      ;(await reportePDF(r, { usuario, detalle })).save(`${archivo}.pdf`)
    } catch (e) {
      toast.error(`No se pudo descargar el PDF: ${(e as Error).message}`)
    } finally {
      setOcupado(false)
    }
  }
  return (
    <>
      {filtro && <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
        <input type="checkbox" checked={conLista} onChange={(e) => setConLista(e.target.checked)} className="size-4 accent-brand-600" /> Incluir la lista detallada en el PDF
      </label>}
      <ReportExport archivo={archivo} etiqueta="Descargar Excel" hojas={async () => {
        const d = filtro ? await ambos(filtro) : null
        return [{ nombre: 'Resumen', filas: r.resumen.map((Resumen) => ({ Resumen })) }, ...r.bloques.filter((b) => b.filas.length).map((b) => hoja(NOMBRE_HOJA[b.id] ?? b.id, b.cols, b.filas)),
          ...(d ? (['compras', 'salidas'] as const).filter((t) => d[t].filas.length).map((t) => hoja(TITULO_DETALLE[t], colsDetalle(t), d[t].filas)) : [])]
      }} />
      <button type="button" className={btnClass()} disabled={ocupado} onClick={pdf}>{ocupado ? <LoaderCircle className="size-4 animate-spin" /> : <FileDown className="size-4" />} Descargar PDF</button>
    </>
  )
}
