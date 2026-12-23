import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { hoyLima } from '@/lib/format'
import { mesValido, type DatosKardex } from '@/lib/produccion'
import { sp } from '@/lib/utils'
import { HojaKardex } from './hoja-kardex'

export const metadata = { title: 'Kardex de carnes' }

export default async function KardexCarnesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await connection()   // la fecha de hoy se lee en cada visita
  const mes = mesValido(sp(await searchParams, 'mes'))
  const { data, error } = await (await createClient()).rpc('fn_prod_kardex', { p_mes: `${mes}-01` })
  if (error) throw new Error(`No se pudo abrir el kardex: ${error.message}`)
  return <HojaKardex datos={data as DatosKardex} mes={mes} hoy={hoyLima()} />
}
