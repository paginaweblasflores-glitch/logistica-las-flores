import { Calculator, ClipboardList, Table2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { claveBorrador, getPanel } from '@/lib/session'
import { fmtDate, fmtInt, fmtSoles, hoyLima } from '@/lib/format'
import { resolverPeriodo } from '@/lib/periodo'
import { cantidadDe, claveItem, nombrePedido, nombreUnidad, sumaTotal, type DatosArea, type DatosPedido } from '@/lib/pedidos'
import { sp } from '@/lib/utils'
import { ActualizarAlVolver } from '@/components/actualizar-al-volver'
import { PeriodoSelector } from '@/components/periodo-selector'
import { PrintButton } from '@/components/print-button'
import { ReportExport } from '@/components/report-export'
import { Badge, EmptyState, PageHeader, Section, Table, Td, Th } from '@/components/ui'
import { PedidoActual, PedidoDelArea } from './area'
import { ListaDeCompras, Llego } from './compras'
import { ChipsPedido, EstadoPedidoBadge, pedidoElegido } from './datos'
import { VerificarPeso } from './verificar'

export const metadata = { title: 'Verduras y frutas' }

/** Una dirección para todos: cada panel ve su parte del pedido (la base entrega a cada uno solo lo que le toca). */
export default async function PedidosPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const [params, panel] = await Promise.all([searchParams, getPanel()])
  if (panel === 'utensilios' || panel === 'pedidos') return <DelArea p={sp(params, 'p')} />
  if (panel === 'contabilidad') return <Totales params={params} />
  const datos = await pedidoElegido(sp(params, 'p'))
  const hoy = hoyLima()
  return (
    <>
      <ActualizarAlVolver />
      <PageHeader title={panel === 'compras' ? 'Lista de compras' : panel === 'produccion' ? 'Verificar peso' : 'Verduras y frutas'}
        description={<EstadoPedidoBadge pedido={datos.pedido} />}
        actions={panel === 'logistica' && datos.items.length > 0 ? <><Excel datos={datos} /><PrintButton /></> : undefined} />
      <ChipsPedido pedidos={datos.pedidos} actual={datos.pedido.id} ruta="/pedidos" />
      {/* la clave es el pedido: al cambiar de día no queda nada escrito del anterior */}
      {panel === 'compras' ? <ListaDeCompras key={datos.pedido.id} datos={datos} hoy={hoy} />
        : panel === 'produccion' ? <VerificarPeso key={datos.pedido.id} datos={datos} /> : <TablaCompleta datos={datos} />}
    </>
  )
}

/** Con `?p=` el detalle de un pedido del área («abierto» = el actual); sin él, agregar productos y la lista de sus pedidos. */
async function DelArea({ p }: { p: string | undefined }) {
  const [{ data, error }, borrador] = await Promise.all([(await createClient()).rpc('fn_pd_area'), claveBorrador('verduras')])
  if (error) throw error
  const datos = data as DatosArea
  const volver = { href: '/pedidos', label: 'Pedido de verduras' }
  const anterior = datos.anteriores.find((a) => a.id === p)
  if (p === 'abierto') {
    return <><ActualizarAlVolver /><PageHeader title={`Pedido actual · ${datos.area}`} back={volver} /><PedidoActual lineas={datos.lineas} /></>
  }
  if (anterior) {
    return (
      <>
        <PageHeader title={`Pedido del ${fmtDate(anterior.fecha)} · ${datos.area}`} back={volver} />
        <Section icon={ClipboardList} title="Productos" stats={[{ label: 'Productos', value: fmtInt(anterior.lineas.length) }]} bodyClassName="p-0">
          <Table>
            <thead><tr><Th>Producto</Th><Th right>Cantidad</Th></tr></thead>
            <tbody>{anterior.lineas.map((l) => (
              <tr key={`${l.nombre}|${l.unidad}`}><Td className="font-semibold">{l.nombre}</Td><Td right className="whitespace-nowrap">{cantidadDe(l.cantidad, l.unidad)}</Td></tr>
            ))}</tbody>
          </Table>
        </Section>
      </>
    )
  }
  return (
    <>
      <ActualizarAlVolver />
      <PageHeader title={`Pedido de verduras · ${datos.area}`} />
      <PedidoDelArea datos={datos} borrador={borrador} />
    </>
  )
}

/** Contabilidad: solo el total de cada día. */
async function Totales({ params }: { params: Record<string, string> }) {
  const periodo = resolverPeriodo({ periodo: sp(params, 'periodo') || undefined, desde: sp(params, 'desde'), hasta: sp(params, 'hasta') })
  const { data, error } = await (await createClient()).rpc('fn_pd_totales', { p_desde: periodo.desde, p_hasta: periodo.hasta })
  if (error) throw error
  const dias = (data ?? []) as { fecha: string; total: number; terminado: boolean }[]
  return (
    <>
      <PageHeader title="Verduras y frutas" />
      <div className="mb-4"><PeriodoSelector actual={periodo.key} desde={periodo.desde} hasta={periodo.hasta} base="/pedidos" /></div>
      <Section icon={Calculator} title="Total por día" stats={[{ label: 'Total', value: fmtSoles(dias.reduce((s, d) => s + Number(d.total), 0)) }]} bodyClassName="p-0">
        {dias.length ? (
          <Table>
            <thead><tr><Th>Día</Th><Th>Estado</Th><Th right>Total</Th></tr></thead>
            <tbody>{dias.map((d) => (
              <tr key={d.fecha}><Td className="tabular">{fmtDate(d.fecha)}</Td><Td>{d.terminado ? <Badge tone="green">Conforme</Badge> : <Badge tone="amber">En proceso</Badge>}</Td>
                <Td right className="font-bold">{fmtSoles(d.total)}</Td></tr>
            ))}</tbody>
          </Table>
        ) : <EmptyState title="Sin compras en estas fechas" />}
      </Section>
    </>
  )
}

const porAreas = (i: DatosPedido['items'][number]) => i.areas.map((a) => `${a.area} ${cantidadDe(a.cantidad, i.unidad)}`).join(' · ')

/** Logística: todas las columnas del cuaderno. */
function TablaCompleta({ datos }: { datos: DatosPedido }) {
  return (
    <Section icon={Table2} title={nombrePedido(datos.pedido)} bodyClassName="p-0"
      stats={[{ label: 'Productos', value: fmtInt(datos.items.length) }, { label: 'Total', value: fmtSoles(sumaTotal(datos.items)) }]}>
      {datos.items.length ? (
        <Table>
          <thead><tr><Th>Producto</Th><Th>Áreas</Th><Th right>Requerida</Th><Th right>Ingreso</Th><Th right>Precio</Th><Th right>Total</Th><Th>Observaciones</Th></tr></thead>
          <tbody>{datos.items.map((i) => (
            <tr key={claveItem(i)}>
              <Td className="font-semibold">{i.nombre}</Td>
              <Td className="min-w-44 text-xs">{porAreas(i)}</Td>
              <Td right className="whitespace-nowrap">{cantidadDe(i.pedido, i.unidad)}</Td>
              <Td right className="whitespace-nowrap"><Llego i={i} /></Td>
              <Td right className="whitespace-nowrap">{i.precio !== null ? <>{fmtSoles(i.precio)} <span className="text-xs text-muted">por {nombreUnidad(i.precio_unidad!)}</span></> : '—'}</Td>
              <Td right className="font-bold whitespace-nowrap">{fmtSoles(i.total)}</Td>
              <Td className="text-xs">{i.observacion}</Td>
            </tr>
          ))}</tbody>
        </Table>
      ) : <EmptyState title="Todavía nadie ha pedido nada" />}
    </Section>
  )
}

function Excel({ datos }: { datos: DatosPedido }) {
  return (
    <ReportExport archivo={`Verduras_${datos.pedido.fecha ?? 'pedido_abierto'}`} hojas={[{ nombre: 'Compra', filas: datos.items.map((i) => ({
      Producto: i.nombre, 'Áreas': porAreas(i), 'Cantidad requerida': i.pedido, Unidad: i.unidad, 'Cantidad de ingreso': i.ingreso, 'Unidad de ingreso': i.ingreso_unidad,
      'Precio (S/)': i.precio, 'Precio por': i.precio_unidad, 'Total (S/)': i.total, Observaciones: i.observacion })) }]} />
  )
}
