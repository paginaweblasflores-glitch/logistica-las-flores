import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { hoyLima } from '@/lib/format'
import { mesValido, type Cuaderno, type DatosCuaderno } from '@/lib/produccion'
import { sp } from '@/lib/utils'
import { HojaCuaderno } from './hoja-cuaderno'

/** Papa y Compra de carnes: el mismo cuaderno, cada uno en su módulo. */
export async function PantallaCuaderno({ cuaderno, searchParams }: { cuaderno: Cuaderno; searchParams: Promise<Record<string, string>> }) {
  await connection()   // la fecha de hoy se lee en cada visita
  const mes = mesValido(sp(await searchParams, 'mes'))
  const { data, error } = await (await createClient()).rpc('fn_prod_cuaderno', { p_mes: `${mes}-01` })
  if (error) throw new Error(`No se pudo abrir el cuaderno: ${error.message}`)
  return <HojaCuaderno key={cuaderno} cuaderno={cuaderno} datos={data as DatosCuaderno} mes={mes} hoy={hoyLima()} />
}
