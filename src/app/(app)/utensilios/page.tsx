import { ClipboardCheck, Plus, RotateCcw, UtensilsCrossed } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { fmtInt, hoyLima } from '@/lib/format'
import { fotoUtensilio, nombreMes } from '@/lib/utensilios'
import { sp } from '@/lib/utils'
import { PageHeader, Section, Badge, EmptyState, FilterBar, FilterField, LinkButton, Note } from '@/components/ui'
import { areaElegida, ChipsArea } from './datos'
import { ListaUtensilios } from './fila'

export const metadata = { title: 'Utensilios' }

type U = { id: string; nombre: string; especificacion: string | null; marca: string | null; ubicacion: string | null
  foto: string | null; costo: number | null; stock: number; contado_at: string | null }
type R = { utensilio_id: string; cantidad: number; costo: number | null; utensilio: { nombre: string } }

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

  return (
    <>
      <PageHeader
        title={jefe ? `Utensilios · ${area.nombre}` : 'Utensilios por área'}
        actions={jefe ? <>
          <LinkButton href="/utensilios/conteo"><ClipboardCheck className="size-4" /> Hacer conteo</LinkButton>
          <LinkButton href="/utensilios/nuevo" variant="outline"><Plus className="size-4" /> Agregar utensilio</LinkButton>
        </> : <LinkButton href={`/utensilios/nuevo?area=${area.id}`} variant="outline"><Plus className="size-4" /> Agregar utensilio</LinkButton>}
      />
      {!jefe && <ChipsArea areas={areas} actual={area.id} ruta="/utensilios" />}

      {!jefe && sinCosto > 0 && (
        <div className="mb-4"><Note tone="warn">{sinCosto} utensilio(s) sin precio: sin precio no se descuentan sus roturas.</Note></div>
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
            <ListaUtensilios lista={lista.map((u) => ({ ...u, foto: fotoUtensilio(u.foto) }))} precioEditable={!jefe} />
          </>
        ) : <EmptyState title={q ? 'Ningún utensilio con ese nombre' : 'Sin utensilios'}
                        action={q ? undefined : <LinkButton href={jefe ? '/utensilios/nuevo' : `/utensilios/nuevo?area=${area.id}`}><Plus className="size-4" /> Agregar utensilio</LinkButton>} />}
      </Section>
    </>
  )
}
