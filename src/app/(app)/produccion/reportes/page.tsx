import { createClient } from '@/lib/supabase/server'
import { getUsuario } from '@/lib/session'
import { hoyLima } from '@/lib/format'
import { rangoReporte } from '@/lib/periodo'
import { reporteProduccion, type DatosReporteProduccion } from '@/lib/reporte-produccion'
import { DescargasReporte } from '@/components/reporte/descargas'
import { PeriodoReporte } from '@/components/reporte/periodo'
import { VistaReporte } from '@/components/reporte/vista'
import { PageHeader } from '@/components/ui'

export const metadata = { title: 'Reporte de producción' }

export default async function ReporteProduccionPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const [params, usuario, supabase] = await Promise.all([searchParams, getUsuario(), createClient()])
  const hoy = hoyLima(), rango = rangoReporte(params, hoy)
  const { data, error } = await supabase.rpc('fn_prod_reporte', { p_desde: rango.desde, p_hasta: rango.hasta, p_desde_ant: rango.desdeAnt, p_hasta_ant: rango.hastaAnt })
  if (error) throw new Error(`No se pudo calcular el reporte: ${error.message}`)
  const reporte = reporteProduccion(data as DatosReporteProduccion, rango)
  return (
    <>
      <PageHeader title="Reportes" description={reporte.titulo} actions={<DescargasReporte reporte={reporte} usuario={usuario.nombre} />} />
      <PeriodoReporte key={`${rango.modo}${rango.desde}${rango.hasta}`} rango={rango} hoy={hoy} />
      <VistaReporte reporte={reporte} />
    </>
  )
}
