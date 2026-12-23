import { Landmark } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getAlmacenActivo, getAmbito, getPanel, getUsuario } from '@/lib/session'
import { hoyLima } from '@/lib/format'
import { rangoReporte } from '@/lib/periodo'
import { estadoLibro, type CompraLibro } from '@/lib/pedidos'
import { construirReporte, type DatosReporte, type Detalle, type FiltroDetalle, type TipoDetalle } from '@/lib/reporte'
import { PageHeader, LinkButton } from '@/components/ui'
import { PeriodoReporte } from '@/components/reporte/periodo'
import { DescargasReporte } from '@/components/reporte/descargas'
import { VistaReporte } from '@/components/reporte/vista'
import { DetalleReporte } from '@/components/reporte/tabla'
import { StockActual } from './stock-actual'

export const metadata = { title: 'Reportes' }

const FILAS = 10   // de la lista detallada, al abrir

/** Reportes de Logística (el negocio elegido arriba, o los dos) y de cada almacén (el suyo): el mismo reporte, cada uno con lo que puede ver. */
export default async function ReportesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const [params, panel, { local }, sel, usuario, supabase] = await Promise.all([searchParams, getPanel(), getAmbito(), getAlmacenActivo(), getUsuario(), createClient()])
  const hoy = hoyLima(), rango = rangoReporte(params, hoy), almacen = panel === 'almacen'
  const filtro: FiltroDetalle = { local: local?.id ?? null, almacen: sel.id, desde: rango.desde, hasta: rango.hasta }
  const detalle = (p_tipo: TipoDetalle) => supabase.rpc('fn_reporte_detalle', { p_tipo, p_local: filtro.local, p_almacen: filtro.almacen, p_desde: rango.desde, p_hasta: rango.hasta, p_limite: FILAS, p_salto: 0 })
  const [rep, compras, salidas, libro] = await Promise.all([
    supabase.rpc('fn_reporte', { p_local: filtro.local, p_almacen: filtro.almacen, p_desde: rango.desde, p_hasta: rango.hasta, p_desde_ant: rango.desdeAnt, p_hasta_ant: rango.hastaAnt }),
    detalle('compras'), detalle('salidas'),
    // las verduras son de Las Flores y van aparte del almacén
    !almacen && local?.codigo !== 'UM' ? supabase.rpc('fn_pd_libro', { p_desde: rango.desde, p_hasta: rango.hasta }) : null,
  ])
  const error = rep.error ?? compras.error ?? salidas.error
  if (error) throw new Error(`No se pudo calcular el reporte: ${error.message}`)

  const conformes = ((libro?.data ?? []) as CompraLibro[]).filter((c) => estadoLibro(c).nombre === 'Conforme')
  const reporte = construirReporte(rep.data as DatosReporte, rango, {
    panel: almacen ? 'almacen' : 'logistica', codigo: local?.codigo ?? 'LF',
    negocio: `${local?.nombre ?? 'Restaurante Las Flores y Hotel Umaru'}${sel.actual ? ` · ${sel.actual.corto}` : ''}`,
    verduras: { compras: conformes.length, total: conformes.reduce((s, c) => s + Number(c.total ?? 0), 0) },
  })
  const clave = JSON.stringify(filtro)   // al cambiar el periodo o el almacén, la lista vuelve a su primera página

  return (
    <>
      <PageHeader title="Reportes" description={reporte.negocio}
        actions={<>
          {!almacen && <LinkButton href="/reportes/directorio" variant="outline"><Landmark className="size-4" /> Informe al Directorio</LinkButton>}
          <DescargasReporte reporte={reporte} filtro={filtro} usuario={usuario.nombre} />
        </>} />
      {almacen && local && <StockActual local={local} almacen={sel.id} />}
      <PeriodoReporte key={`${rango.modo}${rango.desde}${rango.hasta}`} rango={rango} hoy={hoy} />
      <VistaReporte reporte={reporte} />
      <DetalleReporte key={`c${clave}`} tipo="compras" filtro={filtro} inicial={compras.data as Detalle} size={FILAS} />
      <DetalleReporte key={`s${clave}`} tipo="salidas" filtro={filtro} inicial={salidas.data as Detalle} size={FILAS} />
    </>
  )
}
