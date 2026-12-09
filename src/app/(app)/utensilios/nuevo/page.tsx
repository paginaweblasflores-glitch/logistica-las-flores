import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/ui'
import { areaElegida } from '../datos'
import { FichaUtensilio } from '../ficha'

export const metadata = { title: 'Agregar utensilio' }

export default async function NuevoUtensilioPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { area: param } = await searchParams
  const { jefe, area } = await areaElegida(param)
  if (!area) redirect('/utensilios')
  const volver = jefe ? '/utensilios' : `/utensilios?area=${area.id}`
  return (
    <>
      <PageHeader title={`Agregar utensilio · ${area.nombre}`} back={{ href: volver, label: 'Utensilios' }}
        description="Su cantidad se escribe en el conteo." />
      <FichaUtensilio area={area.id} volver={volver} />
    </>
  )
}
