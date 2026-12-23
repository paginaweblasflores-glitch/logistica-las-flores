import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { haceDiasLima, hoyLima } from '@/lib/format'
import { diasDelMes, mesValido, type DatosVentas } from '@/lib/produccion'
import { sp } from '@/lib/utils'
import { HojaVenta } from './hoja-venta'

export const metadata = { title: 'Venta del día' }

export default async function VentaDelDiaPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await connection()   // la fecha de hoy se lee en cada visita
  const params = await searchParams
  const ayer = haceDiasLima(1), mes = mesValido(sp(params, 'mes'), ayer)
  const { data, error } = await (await createClient()).rpc('fn_prod_ventas', { p_mes: `${mes}-01` })
  if (error) throw new Error(`No se pudo abrir la venta: ${error.message}`)
  // la hojita que llega cada mañana es la del día anterior
  return <HojaVenta key={mes} datos={data as DatosVentas} mes={mes} inicial={ayer.startsWith(mes) ? ayer : diasDelMes(mes).filter((d) => d <= hoyLima()).at(-1)!} hoy={hoyLima()} ayer={ayer} />
}
