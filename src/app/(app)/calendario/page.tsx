import { createClient } from '@/lib/supabase/server'
import { sp } from '@/lib/utils'
import { hoyLima } from '@/lib/format'
import { moverMes, type Actividad, type TipoActividad } from '@/lib/calendario'
import { CalendarioMes } from './mes'

export const metadata = { title: 'Calendario' }

/** Calendario de Logística: lo que toca hacer cada día del mes. El aviso sale en la campanita. */
export default async function CalendarioPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams
  const hoy = hoyLima()
  const pedido = sp(params, 'mes')
  const mes = /^20\d{2}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : hoy.slice(0, 7)
  const supabase = await createClient()
  const [{ data, error }, { data: tipos, error: errorTipos }] = await Promise.all([
    supabase.from('calendario_actividad').select('id, fecha, tipo:calendario_tipo(nombre, color), titulo, detalle, dias_aviso')
      .gte('fecha', `${mes}-01`).lt('fecha', `${moverMes(mes, 1)}-01`).order('fecha').order('created_at').order('titulo'),
    supabase.from('calendario_tipo').select('nombre, color').order('orden').order('created_at'),
  ])
  if (error || errorTipos) throw error ?? errorTipos

  return <CalendarioMes key={mes} mes={mes} hoy={hoy} tipos={(tipos ?? []) as TipoActividad[]} actividades={(data ?? []) as unknown as Actividad[]} />
}
