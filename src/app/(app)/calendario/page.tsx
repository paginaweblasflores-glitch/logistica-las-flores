import { ChevronLeft, ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { sp } from '@/lib/utils'
import { hoyLima, MESES } from '@/lib/format'
import { moverMes, type Actividad, type TipoActividad } from '@/lib/calendario'
import { PageHeader, LinkButton } from '@/components/ui'
import { CalendarioMes } from './mes'

export const metadata = { title: 'Calendario' }

/** Calendario de Logística: lo que toca hacer cada día del mes. El aviso sale en la campanita. */
export default async function CalendarioPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams
  const hoy = hoyLima()
  const pedido = sp(params, 'mes')
  const mes = /^20\d{2}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : hoy.slice(0, 7)
  const dia = sp(params, 'dia')
  const supabase = await createClient()
  const [{ data, error }, { data: tipos, error: errorTipos }] = await Promise.all([
    supabase.from('calendario_actividad').select('id, fecha, tipo:calendario_tipo(nombre, color), titulo, detalle, dias_aviso')
      .gte('fecha', `${mes}-01`).lt('fecha', `${moverMes(mes, 1)}-01`).order('fecha').order('created_at').order('titulo'),
    supabase.from('calendario_tipo').select('nombre, color').order('orden').order('created_at'),
  ])
  if (error || errorTipos) throw error ?? errorTipos
  const inicial = dia.startsWith(`${mes}-`) ? dia : hoy.startsWith(mes) ? hoy : `${mes}-01`

  return (
    <>
      <PageHeader title={`${MESES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}`} actions={<>
        <LinkButton href={`/calendario?mes=${moverMes(mes, -1)}`} variant="outline"><ChevronLeft className="size-4" /> Anterior</LinkButton>
        <LinkButton href="/calendario" variant="outline">Hoy</LinkButton>
        <LinkButton href={`/calendario?mes=${moverMes(mes, 1)}`} variant="outline">Siguiente <ChevronRight className="size-4" /></LinkButton>
      </>} />
      <CalendarioMes key={`${mes}|${inicial}`} mes={mes} hoy={hoy} inicial={inicial} tipos={(tipos ?? []) as TipoActividad[]}
        actividades={(data ?? []) as unknown as Actividad[]} />
    </>
  )
}
