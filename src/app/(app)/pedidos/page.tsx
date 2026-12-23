import { Scale, Table2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { claveBorrador, getPanel } from '@/lib/session'
import { fmtSoles, hoyLima } from '@/lib/format'
import { resolverPeriodo } from '@/lib/periodo'
import { codigoCompra, estadoLibro, type CompraLibro, type DatosArea } from '@/lib/pedidos'
import { sp } from '@/lib/utils'
import { ActualizarAlVolver } from '@/components/actualizar-al-volver'
import { PeriodoSelector } from '@/components/periodo-selector'
import { PrintButton } from '@/components/print-button'
import { ReportExport } from '@/components/report-export'
import { EmptyState, PageHeader, Section } from '@/components/ui'
import { PedidoDelArea } from './area'
import { HojaDeCompra, ListaDeCompras } from './compras'
import { EstadoPedidoBadge, leerPedido } from './datos'
import { TablaLibro } from './detalle/tabla'
import { PantallaCompras } from './lista-compras'

export const metadata = { title: 'Verduras y frutas' }

/** Una dirección para todos: cada panel ve su parte del pedido (la base entrega a cada uno solo lo que le toca). */
export default async function PedidosPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const [params, panel] = await Promise.all([searchParams, getPanel()])
  if (panel === 'utensilios' || panel === 'pedidos') return <DelArea />
  if (panel === 'compras') return <PorComprar />
  if (panel === 'produccion') return <PantallaCompras titulo="Recepción" icono={Scale} ruta="/pedidos/verificar" params={params} />
  return <Libro params={params} />
}

/** Compras: lo que hay que comprar ahora. Las cerradas pasan a «Registrar precios». */
async function PorComprar() {
  const datos = (await leerPedido())!      // siempre hay un pedido abierto
  const hoy = hoyLima()
  return (
    <>
      <ActualizarAlVolver />
      <PageHeader title="Lista de compras" description={<EstadoPedidoBadge pedido={datos.pedido} />} actions={datos.items.length ? <PrintButton /> : undefined} />
      <ListaDeCompras key={datos.pedido.id} datos={datos} hoy={hoy} />
      <HojaDeCompra datos={datos} hoy={hoy} />
    </>
  )
}

async function DelArea() {
  const [{ data, error }, borrador] = await Promise.all([(await createClient()).rpc('fn_pd_area'), claveBorrador('verduras')])
  if (error) throw error
  const datos = data as DatosArea
  return (
    <>
      <ActualizarAlVolver />
      <PageHeader title={`Pedido · ${datos.area}`} />
      <PedidoDelArea datos={datos} borrador={borrador} />
    </>
  )
}

/** Contabilidad (las conformes con todos sus precios) y Logística (todas, y el pedido abierto): una fila por compra. */
async function Libro({ params }: { params: Record<string, string> }) {
  const periodo = resolverPeriodo({ periodo: sp(params, 'periodo') || undefined, desde: sp(params, 'desde'), hasta: sp(params, 'hasta') })
  const { data, error } = await (await createClient()).rpc('fn_pd_libro', { p_desde: periodo.desde, p_hasta: periodo.hasta })
  if (error) throw error
  const compras = data as CompraLibro[]
  return (
    <>
      <ActualizarAlVolver />
      <PageHeader title="Verduras y frutas" actions={compras.length ? <ReportExport archivo={`Compras_verduras_${periodo.desde}_${periodo.hasta}`} hojas={[{ nombre: 'Compras', filas: compras.map((c) => ({
        'N°': codigoCompra(c.numero), 'Día de compra': c.fecha, Estado: estadoLibro(c).nombre, Productos: c.productos, 'Total (S/)': c.total })) }]} /> : undefined} />
      <div className="mb-4"><PeriodoSelector actual={periodo.key} desde={periodo.desde} hasta={periodo.hasta} base="/pedidos" /></div>
      <Section icon={Table2} title="Compras" stats={[{ label: 'Total', value: fmtSoles(compras.reduce((s, c) => s + (c.total ?? 0), 0)) }]} bodyClassName="p-0">
        {compras.length ? <TablaLibro compras={compras} /> : <EmptyState title="Sin compras en estas fechas" />}
      </Section>
    </>
  )
}
