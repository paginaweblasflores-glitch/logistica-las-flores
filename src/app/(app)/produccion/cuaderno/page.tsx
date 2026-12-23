import { createClient } from '@/lib/supabase/server'
import { hoyLima } from '@/lib/format'
import { mesValido, type DatosCuaderno } from '@/lib/produccion'
import { sp } from '@/lib/utils'
import { HojaCuaderno } from './hoja-cuaderno'

export const metadata = { title: 'Papa y carnes' }

export default async function PapaYCarnesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const mes = mesValido(sp(await searchParams, 'mes'))
  const { data, error } = await (await createClient()).rpc('fn_prod_cuaderno', { p_mes: `${mes}-01` })
  if (error) throw new Error(`No se pudo abrir el cuaderno: ${error.message}`)
  return <HojaCuaderno datos={data as DatosCuaderno} mes={mes} hoy={hoyLima()} />
}
