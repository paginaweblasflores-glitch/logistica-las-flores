import { CalendarCheck } from 'lucide-react'
import { check } from '@/lib/actions'
import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { MESES, hoyLima } from '@/lib/format'
import { diasDelMes, mesValido } from '@/lib/produccion'
import { cn, sp } from '@/lib/utils'
import { MesHoja } from '@/components/hoja'
import { PrintButton } from '@/components/print-button'
import { PageHeader, Section } from '@/components/ui'
import { ESTILO } from './estilo'
import { GrillaDiagrama } from './grilla'

export const metadata = { title: 'Diagrama de producción' }

export default async function DiagramaPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await connection()   // la fecha de hoy se lee en cada visita
  const mes = mesValido(sp(await searchParams, 'mes')), dias = diasDelMes(mes), hoy = hoyLima()
  const [y, m] = mes.split('-').map(Number)
  const supabase = await createClient()
  const [funciones, marcas] = await Promise.all([
    supabase.from('prod_funcion').select('id, nombre, frecuencia').eq('activo', true).order('orden').then(check),
    supabase.from('prod_funcion_marca').select('funcion_id, fecha, estado').gte('fecha', dias[0]).lte('fecha', dias.at(-1)!).then(check),
  ])
  return (
    <>
      <PageHeader title="Diagrama de producción" actions={<><MesHoja mes={mes} hoy={hoy} ruta="/produccion/diagrama" /><PrintButton /></>} />
      <Section icon={CalendarCheck} title={`${MESES[m - 1]} ${y}`} bodyClassName="p-0"
        actions={<div className="flex flex-wrap items-center gap-3 text-xs">
          {(['ok', 'proceso', 'no'] as const).map((e) => (
            <span key={e} className="flex items-center gap-1.5"><span className={cn('rounded px-1.5 py-0.5 text-[10px] font-bold', ESTILO[e].clase)}>{ESTILO[e].texto}</span>
              {e === 'ok' ? 'Completado' : e === 'proceso' ? 'En proceso' : 'No se realizó'}</span>
          ))}
        </div>}>
        <GrillaDiagrama key={mes} mes={mes} funciones={funciones ?? []} marcas={Object.fromEntries((marcas ?? []).map((x) => [`${x.funcion_id}|${x.fecha}`, x.estado]))} hoy={hoy} />
      </Section>
    </>
  )
}
