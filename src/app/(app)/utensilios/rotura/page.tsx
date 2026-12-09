import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { hoyLima } from '@/lib/format'
import { primerDiaAbierto } from '@/lib/utensilios'
import { PageHeader, Note, EmptyState, LinkButton } from '@/components/ui'
import { areaElegida } from '../datos'
import { FormRotura } from './formulario'

export const metadata = { title: 'Registrar rotura' }

export default async function RoturaPage() {
  const { jefe, area } = await areaElegida(undefined)
  if (!jefe || !area) redirect('/utensilios')
  const supabase = await createClient()
  const [{ data: us, error }, { data: cs, error: e2 }] = await Promise.all([
    supabase.from('utensilio').select('id, nombre, especificacion, stock, costo, contado_at').eq('area_id', area.id).eq('activo', true).order('nombre'),
    supabase.from('utensilio_colaborador').select('nombre').eq('area_id', area.id).eq('activo', true).order('nombre'),
  ])
  if (error || e2) throw error ?? e2
  const contados = (us ?? []).filter((u) => u.contado_at)
  const sinContar = (us ?? []).length - contados.length
  const hoy = hoyLima()

  return (
    <>
      <PageHeader title={`Registrar rotura · ${area.nombre}`} back={{ href: '/utensilios', label: 'Mis utensilios' }}
        description="Lo roto se descuenta solo del stock. Se cobra el 100 % del costo: si alguien lo reconoce, paga solo él; si nadie lo reconoce, se divide en partes iguales entre los involucrados." />
      {sinContar > 0 && contados.length > 0 && (
        <div className="mb-4"><Note tone="warn">{sinContar} utensilio(s) todavía sin contar no aparecen en la lista. <Link href="/utensilios/conteo" className="enlace">Hacer conteo</Link></Note></div>
      )}
      {contados.length ? (
        <FormRotura
          utensilios={contados.map((u) => ({ id: u.id, nombre: u.especificacion ? `${u.nombre} (${u.especificacion})` : u.nombre, stock: u.stock, costo: u.costo }))}
          colaboradores={(cs ?? []).map((c) => c.nombre)} hoy={hoy} minimo={primerDiaAbierto(hoy)} />
      ) : (
        <div className="card"><EmptyState title="Primero haga el conteo" description="Sin el stock real de sus utensilios no se puede registrar una rotura."
          action={<LinkButton href="/utensilios/conteo">Hacer conteo</LinkButton>} /></div>
      )}
    </>
  )
}
