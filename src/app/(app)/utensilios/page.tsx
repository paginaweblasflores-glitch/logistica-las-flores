import Link from 'next/link'
import { ClipboardCheck, GlassWater, Plus, RotateCcw, UtensilsCrossed } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { fmtDate, fmtInt, fmtSoles, hoyLima } from '@/lib/format'
import { fotoUtensilio, nombreMes } from '@/lib/utensilios'
import { sp } from '@/lib/utils'
import { PageHeader, Section, Table, Th, Td, Badge, EmptyState, FilterBar, FilterField, LinkButton, Note } from '@/components/ui'
import { ProductoFoto } from '@/components/producto-foto'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { areaElegida, ChipsArea } from './datos'
import { fijarCosto } from './actions'
import { BotonBaja, CantidadPrecio } from './fila'

export const metadata = { title: 'Utensilios' }

type U = { id: string; nombre: string; especificacion: string | null; marca: string | null; ubicacion: string | null
  foto: string | null; costo: number | null; stock: number; contado_at: string | null }
type R = { utensilio_id: string; cantidad: number; costo: number | null; utensilio: { nombre: string } }

/** Precio: el jefe lo escribe una vez (luego con «Editar»); Logística lo corrige desde la lista. */
function celdaPrecio(jefe: boolean) {
  return function Precio(u: U) {
    if (jefe) return u.costo !== null ? fmtSoles(u.costo) : <CantidadPrecio id={u.id} nombre={u.nombre} cantidad={false} precio />
    return (
      <ActionForm action={fijarCosto} className="flex items-center justify-end gap-1.5">
        <input type="hidden" name="id" value={u.id} />
        <input name="costo" type="number" step="0.01" min="0" defaultValue={u.costo ?? ''} placeholder="S/"
               aria-label={`Precio de ${u.nombre}`} className="field h-8 w-24 text-right" />
        <SubmitButton size="sm" variant="outline" soloConCambios>Guardar</SubmitButton>
      </ActionForm>
    )
  }
}

export default async function UtensiliosPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams
  const q = sp(params, 'q').trim()
  const { jefe, areas, area } = await areaElegida(params.area)
  if (!area) return <EmptyState title="Sin área asignada" description="Este usuario no tiene un área de utensilios. Avise a Logística." />

  const mes = hoyLima().slice(0, 7)
  const supabase = await createClient()
  let uq = supabase.from('utensilio').select('id, nombre, especificacion, marca, ubicacion, foto, costo, stock, contado_at')
    .eq('area_id', area.id).eq('activo', true).order('nombre')
  if (q) uq = uq.ilike('nombre', `%${q}%`)
  const [{ data: us, error }, { data: rs, error: e2 }] = await Promise.all([
    uq,
    // lo que se rompió este mes: hay que reponerlo
    supabase.from('utensilio_rotura').select('utensilio_id, cantidad, costo, utensilio:utensilio_id(nombre)')
      .eq('area_id', area.id).eq('anulada', false).gte('fecha', `${mes}-01`),
  ])
  if (error || e2) throw error ?? e2
  const lista = (us ?? []) as U[]
  const sinContar = lista.filter((u) => !u.contado_at).length
  const sinCosto = lista.filter((u) => u.costo === null).length

  const reponer = new Map<string, { nombre: string; cantidad: number }>()
  for (const r of (rs ?? []) as unknown as R[]) {
    const x = reponer.get(r.utensilio_id) ?? { nombre: r.utensilio.nombre, cantidad: 0 }
    x.cantidad += r.cantidad
    reponer.set(r.utensilio_id, x)
  }
  const conteo = Number(params.conteo || 0)
  const precioCelda = celdaPrecio(jefe)

  return (
    <>
      <PageHeader
        title={jefe ? `Utensilios · ${area.nombre}` : 'Utensilios por área'}
        description={jefe
          ? 'Su lista de utensilios con el stock del último conteo. Cada rotura que registre se descuenta sola.'
          : 'El stock real de cada área (del último conteo de su jefe). Usted fija el costo: se usa para los descuentos.'}
        actions={jefe ? <>
          <LinkButton href="/utensilios/rotura"><GlassWater className="size-4" /> Registrar rotura</LinkButton>
          <LinkButton href="/utensilios/conteo" variant="outline"><ClipboardCheck className="size-4" /> Hacer conteo</LinkButton>
          <LinkButton href="/utensilios/nuevo" variant="outline"><Plus className="size-4" /> Agregar utensilio</LinkButton>
        </> : <LinkButton href={`/utensilios/nuevo?area=${area.id}`} variant="outline"><Plus className="size-4" /> Agregar utensilio</LinkButton>}
      />
      {!jefe && <ChipsArea areas={areas} actual={area.id} ruta="/utensilios" />}

      {conteo > 0 && <div className="mb-4"><Note>Conteo guardado: {conteo} utensilio(s) con su stock real.</Note></div>}
      {jefe && sinContar > 0 && (
        <div className="mb-4"><Note tone="warn">
          {sinContar} utensilio(s) sin cantidad: escríbala en la lista o <Link href="/utensilios/conteo" className="enlace">haga el conteo</Link>.
          Sin cantidad no se pueden registrar sus roturas.
        </Note></div>
      )}
      {!jefe && sinCosto > 0 && (
        <div className="mb-4"><Note tone="warn">{sinCosto} utensilio(s) de {area.nombre} sin costo: escríbalo en la columna «Precio» (sin costo, la rotura no se descuenta).</Note></div>
      )}

      {reponer.size > 0 && (
        <Section icon={RotateCcw} title={`Para reponer · ${nombreMes(mes)}`} className="mb-5" bodyClassName="flex flex-wrap gap-2 p-4">
          {[...reponer.values()].sort((a, b) => b.cantidad - a.cantidad).map((x) => (
            <Badge key={x.nombre} tone="amber" className="text-sm">{x.cantidad} {x.nombre}</Badge>
          ))}
        </Section>
      )}

      <FilterBar>
        {!jefe && <input type="hidden" name="area" value={area.id} />}
        <FilterField label="Buscar utensilio" className="min-w-64"><input name="q" defaultValue={q} placeholder="Vaso, plato, jarra…" className="field" /></FilterField>
      </FilterBar>

      <Section icon={UtensilsCrossed} title={area.nombre} bodyClassName="p-0"
        stats={[{ label: 'Utensilios', value: fmtInt(lista.length) }, { label: 'Sin cantidad', value: fmtInt(sinContar) }]}>
        {lista.length ? (
          <>
            {/* computadora: tabla */}
            <Table className="hidden md:block">
              <thead><tr><Th>Utensilio</Th><Th>Ubicación</Th><Th right>Cantidad</Th><Th>Último conteo</Th><Th right>Precio</Th><Th /></tr></thead>
              <tbody>
                {lista.map((u) => (
                  <tr key={u.id}>
                    <Td>
                      <span className="flex items-center gap-3">
                        <ProductoFoto src={fotoUtensilio(u.foto)} alt={u.nombre} size="md" />
                        <span className="min-w-0">
                          <span className="block font-semibold text-ink-900">{u.nombre}</span>
                          {(u.especificacion || u.marca) && <span className="block text-xs text-muted">{[u.especificacion, u.marca].filter(Boolean).join(' · ')}</span>}
                        </span>
                      </span>
                    </Td>
                    <Td className="text-xs">{u.ubicacion ?? '—'}</Td>
                    {!u.contado_at ? (
                      // sin cantidad: cantidad y precio en la misma fila
                      <Td colSpan={jefe ? 3 : 2} className="text-right">
                        <span className="inline-flex"><CantidadPrecio id={u.id} nombre={u.nombre} cantidad precio={jefe && u.costo === null} /></span>
                      </Td>
                    ) : <>
                      <Td right className="text-[15px] font-bold">{fmtInt(u.stock)}</Td>
                      <Td className="text-xs text-muted">{fmtDate(u.contado_at)}</Td>
                    </>}
                    {(!jefe || u.contado_at) && <Td right>{precioCelda(u)}</Td>}
                    <Td right>
                      <span className="flex items-center justify-end gap-1">
                        <Link href={`/utensilios/${u.id}`} className="px-2 text-xs font-semibold text-brand-600">Editar</Link>
                        <BotonBaja id={u.id} nombre={u.nombre} />
                      </span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            {/* celular: tarjetas */}
            <ul className="divide-y divide-line md:hidden">
              {lista.map((u) => (
                <li key={u.id} className="flex gap-3 px-4 py-3">
                  <ProductoFoto src={fotoUtensilio(u.foto)} alt={u.nombre} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block font-semibold text-ink-900">{u.nombre}</span>
                        {(u.especificacion || u.marca) && <span className="block text-xs text-muted">{[u.especificacion, u.marca].filter(Boolean).join(' · ')}</span>}
                      </span>
                      {u.contado_at && (
                        <span className="shrink-0 text-right">
                          <span className="block text-lg leading-tight font-bold tabular">{fmtInt(u.stock)}</span>
                          <span className="block text-xs text-muted tabular">{u.costo !== null ? fmtSoles(u.costo) : 'sin precio'}</span>
                        </span>
                      )}
                    </div>
                    {!u.contado_at
                      ? <div className="mt-2"><CantidadPrecio id={u.id} nombre={u.nombre} cantidad precio={u.costo === null} /></div>
                      : u.costo === null && <div className="mt-2"><CantidadPrecio id={u.id} nombre={u.nombre} cantidad={false} precio /></div>}
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-xs text-muted">{u.ubicacion ?? ''}</span>
                      <span className="flex items-center gap-1">
                        <Link href={`/utensilios/${u.id}`} className="px-2 py-1.5 text-xs font-semibold text-brand-600">Editar</Link>
                        <BotonBaja id={u.id} nombre={u.nombre} />
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : <EmptyState title={q ? 'Ningún utensilio con ese nombre' : 'Sin utensilios'}
                        description={q ? undefined : 'Agregue los utensilios del área y luego haga el primer conteo.'}
                        action={q ? undefined : <LinkButton href={jefe ? '/utensilios/nuevo' : `/utensilios/nuevo?area=${area.id}`}><Plus className="size-4" /> Agregar utensilio</LinkButton>} />}
      </Section>
    </>
  )
}
