import { Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { sp } from '@/lib/utils'
import { fmtInt } from '@/lib/format'
import { PageHeader, Section, EmptyState, FilterBar, FilterField } from '@/components/ui'
import { AgregarPersonal, QuitarPersonal } from './formularios'

export const metadata = { title: 'Personal' }

/** Una sola lista de personal para todas las áreas: de aquí se elige quién paga una rotura. */
export default async function PersonalPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const q = sp(await searchParams, 'q').trim()
  const supabase = await createClient()
  let query = supabase.from('utensilio_colaborador').select('id, nombre').eq('activo', true).order('nombre')
  if (q) query = query.ilike('nombre', `%${q}%`)
  const { data, error } = await query
  if (error) throw error
  const lista = data ?? []

  return (
    <>
      <PageHeader title="Personal" />
      <div className="mb-4"><AgregarPersonal /></div>
      <FilterBar>
        <FilterField label="Buscar" className="min-w-64"><input name="q" defaultValue={q} placeholder="Apellidos o nombres" className="field" /></FilterField>
      </FilterBar>
      <Section icon={Users} title="Lista del personal" bodyClassName="p-0" stats={[{ label: 'Personas', value: fmtInt(lista.length) }]}>
        {lista.length ? (
          <ul className="divide-y divide-line">
            {lista.map((p, i) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="w-7 shrink-0 text-xs text-muted tabular">{i + 1}</span>
                <span className="min-w-0 flex-1 text-sm font-semibold text-ink-900">{p.nombre}</span>
                <QuitarPersonal id={p.id} nombre={p.nombre} />
              </li>
            ))}
          </ul>
        ) : <EmptyState title={q ? 'Nadie con ese nombre' : 'Sin personal'} />}
      </Section>
    </>
  )
}
