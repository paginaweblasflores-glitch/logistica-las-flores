'use client'

import { useState } from 'react'
import { Search } from 'lucide-react'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { ProductoFoto } from '@/components/producto-foto'
import { Badge } from '@/components/ui'
import { cn } from '@/lib/utils'
import { registrarConteo } from '../actions'

type U = { id: string; nombre: string; especificacion: string | null; marca: string | null; ubicacion: string | null
  foto: string | null; stock: number; contado_at: string | null }

/** sin tildes ni mayúsculas, para buscar */
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function FormConteo({ area, lista }: { area: string; lista: U[] }) {
  const [buscar, setBuscar] = useState('')
  // cuántas cantidades lleva escritas
  const [escritos, setEscritos] = useState(0)
  const b = norm(buscar.trim())
  return (
    <ActionForm action={registrarConteo} className="card">
      <input type="hidden" name="area" value={area} />
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <label className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" />
          <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar utensilio…" className="field pl-9" aria-label="Buscar utensilio" />
        </label>
        <span className="text-sm text-muted">{escritos} de {lista.length} contados</span>
      </div>
      <ul className="divide-y divide-line" onInput={(e) => {
        const form = (e.currentTarget as HTMLElement).closest('form')!
        setEscritos([...form.querySelectorAll<HTMLInputElement>('input[name="contado"]')].filter((i) => i.value.trim() !== '').length)
      }}>
        {lista.map((u) => {
          const oculto = !!b && !norm(`${u.nombre} ${u.especificacion ?? ''} ${u.marca ?? ''}`).includes(b)
          return (
            // los ocultos por la búsqueda siguen en el formulario: no se pierde lo ya escrito
            <li key={u.id} className={cn('flex items-center gap-3 px-4 py-2.5', oculto && 'hidden')}>
              <input type="hidden" name="id" value={u.id} />
              <ProductoFoto src={u.foto} alt={u.nombre} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink-900">{u.nombre}</span>
                <span className="block text-xs text-muted">
                  {[u.especificacion, u.marca, u.ubicacion].filter(Boolean).join(' · ') || ' '}
                </span>
              </span>
              <span className="hidden text-right text-xs text-muted sm:block">
                {u.contado_at ? <>Antes: <b className="text-ink-700">{u.stock}</b></> : <Badge tone="amber">Sin contar</Badge>}
              </span>
              <input name="contado" type="number" inputMode="numeric" min="0" step="1" placeholder="Cant."
                     aria-label={`Cantidad contada de ${u.nombre}`} className="field h-11 w-24 text-right text-base font-semibold" />
            </li>
          )
        })}
      </ul>
      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-line bg-white px-4 py-3">
        <input name="observacion" placeholder="Observación (opcional)" className="field min-w-56 flex-1" />
        <SubmitButton listo={(d) => d.getAll('contado').some((v) => String(v).trim() !== '')}
          confirm={`¿Guardar el conteo? Las cantidades escritas (${escritos}) pasan a ser el stock real.`}>
          Guardar conteo
        </SubmitButton>
      </div>
    </ActionForm>
  )
}
