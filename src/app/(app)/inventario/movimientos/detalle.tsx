import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Ban } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getPanel, getAlmacenActivo, soloConsulta } from '@/lib/session'
import { fmtDate, fmtQty, fmtSoles } from '@/lib/format'
import { LOGO_DOC } from '@/lib/empresa'
import { NOMBRE_TIPO, TIPOS_DE, type Sentido } from '@/lib/movimientos'
import { PageHeader, Section, Table, Th, Td, Badge, Note } from '@/components/ui'
import { AnularConMotivo } from '@/components/anular-con-motivo'
import { TicketButton } from '@/components/ticket'
import { anularMovimiento } from './actions'

/** Ficha de una entrada o salida. La salida a un área tiene su ticket (se imprime solo al registrarla). */
export async function DetalleMovimiento({ id, sentido, imprimir }: { id: string; sentido: Sentido; imprimir?: boolean }) {
  const supabase = await createClient()
  const { data } = await supabase.from('movimiento')
    .select(`id, nro, fecha, tipo, anulado, motivo_anulacion, anulado_at, documento, observacion, recibe, referencia_tipo, referencia_id, almacen_id, grupo_id,
             almacen:almacen_id(nombre), local:local_id(codigo, nombre, oc_elaborado_por), area:area_id(nombre),
             movimiento_detalle(id, cantidad, costo_unitario, precio_venta, observacion, fecha_vencimiento, lote_consumo(cantidad, lote:lote_id(fecha_vencimiento)), producto:producto_id(nombre, unidad:unidad_id(codigo), alm:producto_almacen(almacen_id, codigo)))`)
    .eq('id', id).maybeSingle()
  if (!data) notFound()
  type M = { id: string; nro: string | null; fecha: string; tipo: string; anulado: boolean; motivo_anulacion: string | null; anulado_at: string | null
    documento: string | null; observacion: string | null; recibe: string | null; referencia_tipo: string | null; referencia_id: string | null; almacen_id: string
    /** salida de varios almacenes: une las salidas que se hicieron juntas (un solo ticket) */
    grupo_id: string | null
    almacen: { nombre: string }; local: { codigo: string; nombre: string; oc_elaborado_por: string | null }; area: { nombre: string } | null
    movimiento_detalle: { id: string; cantidad: number; costo_unitario: number | null; precio_venta: number | null; observacion: string | null; fecha_vencimiento: string | null
      lote_consumo: { cantidad: number; lote: { fecha_vencimiento: string | null } | null }[]; producto: { nombre: string; unidad: { codigo: string }; alm: { almacen_id: string; codigo: number | null }[] } }[] }
  const m = data as unknown as M
  // una entrada abierta desde /salidas (o al revés): a su historial correcto
  const suSentido: Sentido = TIPOS_DE.entrada.includes(m.tipo) ? 'entrada' : 'salida'
  if (suSentido !== sentido) redirect(`/${suSentido}s/${id}`)

  type Hermana = { id: string; nro: string | null; anulado: boolean; almacen: { nombre: string }
    movimiento_detalle: { cantidad: number; costo_unitario: number | null; precio_venta: number | null; observacion: string | null; lote_consumo: { cantidad: number; lote: { fecha_vencimiento: string | null } | null }[]; producto: { nombre: string; unidad: { codigo: string } } }[] }
  const [panel, sel, { data: grupo }] = await Promise.all([getPanel(), getAlmacenActivo(),
    // las salidas hechas junto con esta en los otros almacenes (mismo ticket)
    m.grupo_id
      ? supabase.from('movimiento').select('id, nro, anulado, almacen:almacen_id(nombre), movimiento_detalle(cantidad, costo_unitario, precio_venta, observacion, lote_consumo(cantidad, lote:lote_id(fecha_vencimiento)), producto:producto_id(nombre, unidad:unidad_id(codigo)))')
          .eq('grupo_id', m.grupo_id).eq('anulado', false).order('nro')
      : Promise.resolve({ data: null })])
  const hermanas = ((grupo ?? []) as unknown as Hermana[])
  const corto = (n: string) => n.replace(/\s*—.*$/, '')
  const ruta = sentido === 'entrada' ? '/entradas' : '/salidas'
  const puedeAnular = panel === 'almacen' && !soloConsulta(sel) && !m.anulado && (m.referencia_tipo === 'manual' || !m.referencia_tipo) && m.tipo !== 'stock_inicial'
  const total = m.movimiento_detalle.reduce((s, d) => s + Number(d.cantidad) * Number(d.costo_unitario ?? 0), 0)
  // vencimiento de lo que se entregó: en la entrada, el de la línea; en la salida, el de los lotes que descontó (el que vence antes)
  const vence = (d: M['movimiento_detalle'][number]) => {
    if (sentido === 'entrada') return d.fecha_vencimiento ? fmtDate(d.fecha_vencimiento) : ''
    const con = d.lote_consumo.filter((c) => c.lote?.fecha_vencimiento)
    return con.map((c) => fmtDate(c.lote!.fecha_vencimiento) + (d.lote_consumo.length > 1 ? ` (${fmtQty(c.cantidad)})` : '')).join(' · ')
  }
  const hayVence = m.movimiento_detalle.some((d) => vence(d))
  const origen = m.referencia_tipo === 'compra' ? `/compras/${m.referencia_id}` : m.referencia_tipo === 'traslado' ? `/traslados/${m.referencia_id}` : null
  const venta = m.tipo === 'salida_venta'
  const conTicket = (m.tipo === 'salida_consumo' || venta) && !m.anulado
  // el ticket: con varias salidas juntas, todos sus productos (con su almacén) y todos los números
  const delTicket = hermanas.length > 1 ? hermanas : [{ ...m, movimiento_detalle: m.movimiento_detalle }]
  // venta interna: la cantidad como se vendió («7 Cajas», anotada al registrar) y el precio por esa unidad
  const comoSeVendio = (d: { cantidad: number; precio_venta: number | null; observacion: string | null; producto: { unidad: { codigo: string } } }) => {
    const n = d.observacion?.match(/^([\d.]+) (.+?) \(1 = [^)]*\)/)
    const cant = n ? Number(n[1]) : Number(d.cantidad)
    return { cantidad: fmtQty(cant), unidad: n ? n[2] : d.producto.unidad.codigo, precio: fmtSoles(Number(d.precio_venta ?? 0) / (cant || 1)), importe: fmtSoles(d.precio_venta) }
  }
  const totalVenta = delTicket.reduce((s, h) => s + h.movimiento_detalle.reduce((t, d) => t + Number(d.precio_venta ?? 0), 0), 0)
  // salida a un área: el precio de cada producto (su costo al salir), el importe y el total
  const importe = (d: { cantidad: number; costo_unitario: number | null }) => Number(d.cantidad) * Number(d.costo_unitario ?? 0)
  const totalSalida = delTicket.reduce((s, h) => s + h.movimiento_detalle.reduce((t, d) => t + importe(d), 0), 0)
  const vencioDe = (d: { lote_consumo: M['movimiento_detalle'][number]['lote_consumo'] }) =>
    d.lote_consumo.filter((c) => c.lote?.fecha_vencimiento).map((c) => fmtDate(c.lote!.fecha_vencimiento) + (d.lote_consumo.length > 1 ? ` (${fmtQty(c.cantidad)})` : '')).join(' · ')

  const datos: [string, React.ReactNode][] = [
    ['Fecha', fmtDate(m.fecha, true)],
    ['Tipo', NOMBRE_TIPO[m.tipo] ?? m.tipo],
    ['Almacén', m.almacen.nombre],
    ...(m.area ? [[sentido === 'entrada' ? 'Área que devuelve' : 'Área destino', m.area.nombre] as [string, string]] : []),
    ...(m.recibe ? [[venta ? 'Cliente' : 'Entregado a', m.recibe] as [string, string]] : []),
    ...(venta ? [['Total de la venta', fmtSoles(m.movimiento_detalle.reduce((t, d) => t + Number(d.precio_venta ?? 0), 0))] as [string, string]] : []),
    ...(m.documento ? [['Documento', origen ? <Link key="d" href={origen} className="enlace">{m.documento.toUpperCase()}</Link> : m.documento.toUpperCase()] as [string, React.ReactNode]] : []),
    ...(m.observacion ? [['Observación', m.observacion] as [string, string]] : []),
  ]

  return (
    <>
      <PageHeader title={`${sentido === 'entrada' ? 'Entrada' : 'Salida'} ${m.nro ?? ''}`} back={{ href: ruta, label: sentido === 'entrada' ? 'Entradas' : 'Salidas' }}
        actions={<>
          {conTicket && (
            <TicketButton auto={imprimir} label="Imprimir ticket" data={{
              logo: LOGO_DOC[m.local.codigo], negocio: m.local.nombre, titulo: venta ? 'Venta interna' : 'Comprobante de salida de almacén',
              numero: delTicket.map((h) => h.nro ?? '').join(' · '),
              datos: [['Fecha', fmtDate(m.fecha, true)],
                hermanas.length > 1 ? ['Almacenes', delTicket.map((h) => `${corto(h.almacen.nombre)} ${h.nro ?? ''}`).join(' · ')] : ['Almacén', m.almacen.nombre],
                venta ? ['Cliente', m.recibe ?? '—'] : ['Área destino', m.area?.nombre ?? '—']],
              items: delTicket.flatMap((h) => h.movimiento_detalle.map((d) => ({
                descripcion: d.producto.nombre + (hermanas.length > 1 ? ` (${corto(h.almacen.nombre)})` : '') + (vencioDe(d) ? ` · Vence ${vencioDe(d)}` : ''),
                ...(venta ? comoSeVendio(d) : { cantidad: fmtQty(d.cantidad), unidad: d.producto.unidad.codigo, precio: fmtSoles(d.costo_unitario), importe: fmtSoles(importe(d)) }) }))),
              total: fmtSoles(venta ? totalVenta : totalSalida),
              // entrega el almacenero del negocio (Configuración → Firmas) y recibe quien retira (en la venta, el cliente)
              observacion: venta ? [m.observacion, 'No es comprobante de pago.'].filter(Boolean).join(' · ') : m.observacion, firmas: [{ nombre: m.local.oc_elaborado_por, etiqueta: 'Entregado por' }, { nombre: m.recibe, etiqueta: 'Recibí conforme' }],
            }} />
          )}
          {puedeAnular && (
            <AnularConMotivo action={anularMovimiento} campos={{ id: m.id }} titulo={`Anular la ${sentido} ${m.nro ?? ''}`}
              detalle="Los registros no se editan ni se borran: se anulan (se revierte el stock) y se registran de nuevo bien.">
              <Ban className="size-3.5" /> Anular
            </AnularConMotivo>
          )}
        </>} />
      {hermanas.length > 1 && (
        <div className="mb-4"><Note>Se registró junto con {hermanas.filter((h) => h.id !== m.id).map((h, i) => (
          <span key={h.id}>{i > 0 && ', '}<Link href={`/salidas/${h.id}`} className="enlace">{h.nro}</Link> ({corto(h.almacen.nombre)})</span>
        ))}: el ticket para firmar lleva los productos de todas.</Note></div>
      )}
      {m.anulado && <div className="mb-4"><Note tone="warn">Anulada el {fmtDate(m.anulado_at, true)}{m.motivo_anulacion ? <>. Motivo: <b>{m.motivo_anulacion}</b></> : ''}. El stock fue revertido.</Note></div>}
      <Section title="Datos" className="mb-5">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          {datos.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}
          <div><dt className="text-xs text-muted">Estado</dt><dd>{m.anulado ? <Badge tone="dark">Anulada</Badge> : <Badge tone="green">Registrada</Badge>}</dd></div>
        </dl>
      </Section>
      <Section title="Productos" bodyClassName="p-0" stats={[{ label: 'Ítems', value: m.movimiento_detalle.length }, { label: 'Valor', value: fmtSoles(total) }]}>
        <Table>
          <thead><tr><Th>Ítem</Th><Th right>Cód.</Th><Th>Producto</Th><Th right>Cantidad</Th><Th right>Costo unit.</Th><Th right>Importe</Th>{venta && <Th right>Precio de venta</Th>}{hayVence && <Th>Vencimiento</Th>}</tr></thead>
          <tbody>
            {m.movimiento_detalle.map((d, i) => (
              <tr key={d.id}>
                <Td className="text-muted tabular">{i + 1}</Td>
                <Td right className="font-mono text-xs font-semibold">{d.producto.alm.find((a) => a.almacen_id === m.almacen_id)?.codigo ?? '—'}</Td>
                <Td className="font-medium">{d.producto.nombre}</Td>
                <Td right>{fmtQty(d.cantidad)} <span className="text-xs text-muted">{d.producto.unidad.codigo}</span></Td>
                <Td right>{fmtSoles(d.costo_unitario)}</Td>
                <Td right className="font-semibold">{fmtSoles(Number(d.cantidad) * Number(d.costo_unitario ?? 0))}</Td>
                {venta && <Td right className="font-semibold">{fmtSoles(d.precio_venta)}{comoSeVendio(d).unidad !== d.producto.unidad.codigo && <span className="block text-xs font-normal text-muted">{comoSeVendio(d).cantidad} {comoSeVendio(d).unidad}</span>}</Td>}
                {hayVence && <Td className="tabular">{vence(d) || '—'}</Td>}
              </tr>
            ))}
          </tbody>
        </Table>
      </Section>
    </>
  )
}
