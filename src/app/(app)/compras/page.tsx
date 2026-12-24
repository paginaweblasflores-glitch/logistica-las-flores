import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ShoppingCart, Plus, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getAmbito, getPanel } from '@/lib/session'
import { COMPROBANTES, nombreComprobante } from '@/lib/documentos'
import { fmtDate, fmtInt, fmtSoles, hoyLima } from '@/lib/format'
import { sp } from '@/lib/utils'
import { avanceCarpeta, carpetaDeCompra, type Contable, type DocCarpeta } from '@/lib/carpeta'
import { paginar } from '@/lib/paginacion'
import { PageHeader, Section, Table, Th, Td, Pagination, EmptyState, LinkButton, EstadoBadge, Badge, LocalBadge } from '@/components/ui'
import { FiltroColumnaUrl } from '@/components/filtro-columna-url'
import { ExportButton } from '@/components/export-button'

export const metadata = { title: 'Órdenes de compra' }

/** Estado con el que se llega desde el Panel principal («Compras por recibir»); en la lista se quita con su X */
const ESTADOS: Record<string, string> = { aprobada: 'Por recibir' }

export default async function ComprasPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  // el almacén registra la llegada de las compras en Entradas (un solo paso)
  if ((await getPanel()) === 'almacen') redirect('/entradas/nueva?tipo=compra')
  const params = await searchParams
  const [{ local }, supabase] = await Promise.all([getAmbito(), createClient()])
  const { from, to } = paginar(params)
  const estado = Object.hasOwn(ESTADOS, sp(params, 'estado')) ? sp(params, 'estado') : ''
  // los tipos marcados en el encabezado (vacío = ninguno marcado); null = todos
  const documentos = 'documento' in params ? [params.documento].flat().filter((d) => COMPROBANTES.some((c) => c.id === d)) : null
  const hoy = hoyLima(), anio = hoy.slice(0, 4)

  let q = supabase.from('v_compra_resumen')
    .select('id, numero, fecha, local_codigo, proveedor, proveedor_id, ciudad, estado, tipo_documento, numero_documento, items, total, ahorro, costo_transporte, on_time, in_full, horas_entrega, fecha_objetivo, diferencias_precio, solo_fuera_catalogo, cotizacion_id, compra_documento(tipo, estado, numero, fecha, monto, medio, nota, archivo_path, archivo_nombre, archivo_mime), compra_contable(estado, observacion, serie, numero)', { count: 'exact' })
  if (local) q = q.eq('local_id', local.id)
  if (estado) q = q.eq('estado', estado)
  // la que aún no llega no tiene tipo: cuenta como «Sin documento»
  if (documentos?.includes('sin_documento')) q = q.or(`tipo_documento.in.(${documentos.join(',')}),tipo_documento.is.null`)
  else if (documentos) q = q.in('tipo_documento', documentos)
  // la lista y el resumen del año (agregado en la base): al mismo tiempo
  const [{ data, count }, { data: resumen }] = await Promise.all([
    q.order('fecha', { ascending: false }).order('numero', { ascending: false }).range(from, to),
    // todas las compras tienen su OC (también la compra con boleta del almacén: se genera al registrar la entrada)
    supabase.rpc('fn_compras_resumen', { p_local: local?.id ?? null, p_desde: `${anio}-01-01`, p_hasta: hoy }),
  ])
  // avance de la carpeta de cada compra (sus documentos vienen en la misma consulta)
  const avance = (r: Row) => avanceCarpeta(carpetaDeCompra({ ...r, sin_orden: false, cotizacion: r.cotizacion_id ? { id: r.cotizacion_id, numero: '' } : null, contable: Array.isArray(r.compra_contable) ? r.compra_contable[0] ?? null : r.compra_contable }, r.compra_documento))
  const c = resumen as { total: number; transporte: number; ahorro: number; sobrecosto: number; cantidad: number } | null

  type Row = { id: string; numero: string; fecha: string; local_codigo: string; proveedor: string | null; proveedor_id: string | null; ciudad: string | null; estado: string
    tipo_documento: string | null; numero_documento: string | null; items: number; total: number; ahorro: number | null; costo_transporte: number
    on_time: boolean | null; in_full: boolean | null; horas_entrega: number | null; fecha_objetivo: string | null; diferencias_precio: number
    solo_fuera_catalogo: boolean; cotizacion_id: string | null; compra_documento: DocCarpeta[]
    /** desde la vista llega como lista (0 o 1 registro) */
    compra_contable: Contable[] | Contable | null }

  return (
    <>
      <PageHeader title="Órdenes de compra"
        actions={<>
          <ExportButton filename="compras_detalle" table="v_compra_detalle" order="fecha"
            filters={{ local_id: local?.id }}
            columns={{ numero: 'N° compra', fecha: 'Fecha', estado: 'Estado', proveedor: 'Proveedor', ciudad: 'Origen', producto_codigo: 'Código', producto: 'Producto', categoria: 'Categoría', unidad: 'Unidad', cantidad_solicitada: 'Cant. pedida', cantidad_recibida: 'Cant. recibida', precio_unitario: 'Precio', precio_anterior: 'Precio anterior', variacion_pct: 'Variación %', importe: 'Importe' }} />
          <LinkButton href="/compras/nueva"><Plus className="size-4" /> Nueva compra</LinkButton>
        </>} />
      <Section icon={ShoppingCart} title="Compras registradas" bodyClassName="p-0"
        actions={estado ? <LinkButton href="/compras" variant="outline" size="sm">{ESTADOS[estado]} <X className="size-3.5" /><span className="sr-only">Quitar y ver todas</span></LinkButton> : undefined}
        stats={[...(documentos || estado ? [{ label: 'Registros', value: fmtInt(count ?? 0) }] : []), ...(c ? [{ label: `Total ${anio}`, value: fmtSoles(c.total) }, { label: 'Transporte', value: fmtSoles(c.transporte) }, { label: 'Ahorro', value: fmtSoles(c.ahorro) }, { label: 'Sobrecosto', value: fmtSoles(c.sobrecosto) }] : [])]}>
        {data?.length || documentos ? (
          <>
            <Table>
              <thead><tr><Th>N°</Th><Th>Fecha</Th><Th>Negocio</Th><Th>Proveedor</Th><Th>Origen</Th><Th><FiltroColumnaUrl titulo="Documento" clave="documento" opciones={COMPROBANTES} /></Th><Th right>Total</Th><Th right>Ahorro</Th><Th>Entrega</Th><Th>Carpeta</Th><Th>Estado</Th></tr></thead>
              <tbody>
                {((data ?? []) as unknown as Row[]).map((r) => (
                  <tr key={r.id} className="hover:bg-canvas/60">
                    <Td><Link href={`/compras/${r.id}`} className="enlace">{r.numero}</Link>
                      {r.diferencias_precio > 0 && <span className="mt-0.5 block"><Badge tone="amber">Precio ≠ orden</Badge></span>}</Td>
                    <Td className="tabular">{fmtDate(r.fecha)}</Td>
                    <Td><LocalBadge codigo={r.local_codigo} /></Td>
                    <Td>{r.proveedor_id ? <Link href={`/proveedores/${r.proveedor_id}`} className="hover:text-brand-600">{r.proveedor}</Link> : '—'}</Td>
                    <Td>{r.ciudad ?? '—'}</Td>
                    <Td className="text-xs">{nombreComprobante(r.tipo_documento) ?? '—'} {r.numero_documento}</Td>
                    <Td right className="font-semibold">{fmtSoles(r.total)}{r.costo_transporte > 0 && <span className="block text-xs font-normal text-muted">+ {fmtSoles(r.costo_transporte)} flete</span>}</Td>
                    <Td right className={Number(r.ahorro) > 0 ? 'text-leaf-600' : Number(r.ahorro) < 0 ? 'text-brand-700' : 'text-muted'}>{r.ahorro === null ? '—' : fmtSoles(r.ahorro)}</Td>
                    <Td>{r.on_time === null ? <span className="text-xs text-muted">{r.estado === 'aprobada' && r.fecha_objetivo ? `Debe llegar ${fmtDate(r.fecha_objetivo)}` : '—'}</span> : (
                      <span className="flex gap-1">
                        <Badge tone={r.on_time ? 'green' : 'red'}>{r.on_time ? 'A tiempo' : `Tarde ${r.horas_entrega}h`}</Badge>
                        {r.in_full === false && <Badge tone="amber">Incompleta</Badge>}
                      </span>
                    )}</Td>
                    <Td>{r.estado === 'anulada' ? <span className="text-xs text-muted">—</span> : (() => { const a = avance(r)
                      return <Badge tone={a.invalido ? 'red' : a.listos === a.total ? 'green' : r.estado === 'recibida' ? 'amber' : 'gray'}>{a.listos}/{a.total}{a.invalido ? ' · sin comprobante' : ''}</Badge> })()}</Td>
                    <Td><EstadoBadge estado={r.estado} /></Td>
                  </tr>
                ))}
                {!data?.length && <tr><Td colSpan={11}><EmptyState title="Sin compras con ese documento" /></Td></tr>}
              </tbody>
            </Table>
            <Pagination total={count ?? 0} />
          </>
        ) : <EmptyState title="Sin compras" />}
      </Section>
    </>
  )
}

