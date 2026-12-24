'use client'

import { Users } from 'lucide-react'
import { Buscador } from '@/components/buscador'
import { EmptyState, Section } from '@/components/ui'
import { fmtInt } from '@/lib/format'
import { contiene } from '@/lib/texto'
import { useBusqueda } from '@/lib/use-en-direccion'
import { NombrePersonal, QuitarPersonal } from './formularios'

/** La lista del personal, con su buscador. */
export function ListaPersonal({ personal }: { personal: { id: string; nombre: string }[] }) {
  const [q, setQ] = useBusqueda()
  const lista = personal.filter((p) => contiene(p.nombre, q))
  return (
    <Section icon={Users} title="Lista del personal" bodyClassName="p-0" stats={[{ label: 'Personas', value: fmtInt(lista.length) }]}
      actions={<Buscador valor={q} onChange={setQ} placeholder="Apellidos o nombres" />}>
      {lista.length ? (
        <ul className="divide-y divide-line">
          {lista.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-7 shrink-0 text-xs text-muted tabular">{i + 1}</span>
              <NombrePersonal id={p.id} nombre={p.nombre} />
              <QuitarPersonal id={p.id} nombre={p.nombre} />
            </li>
          ))}
        </ul>
      ) : <EmptyState title={personal.length ? 'Nadie con ese nombre' : 'Sin personal'} />}
    </Section>
  )
}
