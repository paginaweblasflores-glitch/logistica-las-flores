import { Suspense } from 'react'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/server'
import { LoginForm } from './login-form'

export const metadata = { title: 'Iniciar sesión' }

/** La tarjeta (logo y título) aparece al instante; la lista de usuarios y los avisos llegan enseguida. */
export default function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-ink-900 px-4 py-10">
      {/* Fondo: negro con resplandor rojo del tulipán */}
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(200_16_46/0.28),transparent_65%)]" />
      <div aria-hidden className="absolute -right-40 -bottom-40 size-[34rem] rounded-full bg-brand-600/20 blur-3xl" />
      <div aria-hidden className="absolute -top-48 -left-40 size-[28rem] rounded-full bg-brand-700/15 blur-3xl" />

      <section className="relative w-full max-w-sm rounded-[28px] bg-white px-8 pt-9 pb-7 shadow-2xl shadow-black/40">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4 grid size-20 place-items-center rounded-full bg-white ring-1 ring-line">
            <Image src="/logo.png" alt="Restaurante Turístico Las Flores" width={72} height={72} priority />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900">Logística Las Flores</h1>
          <p className="mt-1 text-sm text-muted">Restaurante Las Flores · Hotel Umaru</p>
        </div>

        <Suspense fallback={<FormularioEsqueleto />}>
          <Formulario searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  )
}

async function Formulario({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const [{ next, error }, supabase] = await Promise.all([searchParams, createClient()])
  const { data } = await supabase.rpc('fn_usuarios_login')
  const usuarios = ordenLogin(((data ?? []) as { username: string }[]).map((u) => u.username))
  return (
    <>
      {error === 'otro-sistema' && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Este usuario trabaja en el sistema de conteos y producción, no en Logística.
        </p>
      )}
      {error === 'perfil' && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Su cuenta no tiene un perfil asignado en el sistema. Solicite el acceso al administrador.
        </p>
      )}

      <LoginForm next={next ?? '/'} usuarios={usuarios} />

      <p className="mt-7 text-center text-xs text-subtle">Corporación Las Flores · Huamanga, Ayacucho © {new Date().getFullYear()}</p>
    </>
  )
}

/** Mismas medidas que el formulario para que nada salte al completarse. */
function FormularioEsqueleto() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Cargando">
      <div className="h-[68px] rounded-lg bg-canvas" />
      <div className="h-[68px] rounded-lg bg-canvas" />
      <div className="h-11 rounded-lg bg-brand-100" />
      <div className="mx-auto mt-7 h-4 w-56 rounded bg-canvas" />
    </div>
  )
}

/**
 * Orden de la lista de usuarios (pedido del usuario, 2026-12-09): Logística, los almacenes, «Requerimientos» y las
 * 5 áreas de utensilios. No se muestran Producción (otro sistema) ni el nombre anterior «Contadora».
 */
const ORDEN = ['Logística', 'Logística Las Flores', 'Almacén Las Flores', 'Almacén Umaru', 'Requerimientos', 'Jefe de Area', 'Jefe Contable Las Flores',
  'Salón', 'Bar', 'Repostería', 'Azafate', 'Cocina']
const OCULTOS = /^(contadora|producci[oó]n)/i
function ordenLogin(usuarios: string[]) {
  const puesto = (u: string) => { const i = ORDEN.indexOf(u); return i >= 0 ? i : ORDEN.length }   // otros: al final
  return usuarios.filter((u) => !OCULTOS.test(u)).sort((a, b) => puesto(a) - puesto(b) || a.localeCompare(b, 'es'))
}
