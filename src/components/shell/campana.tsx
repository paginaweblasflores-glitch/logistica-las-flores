'use client'

import Link from 'next/link'
import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Bell, ChevronRight, ClipboardCheck, PackageCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { fmtDate } from '@/lib/format'
import { TIPOS_ACTIVIDAD, type TipoActividad } from '@/lib/calendario'
import { ProductoFoto } from '@/components/producto-foto'
import { useCerrarFuera } from '@/lib/use-cerrar-fuera'

/** Almacenes: producto que llegó a su stock mínimo */
export type AlertaStock = {
  producto_id: string; nombre: string; imagen_url: string | null; local_codigo: string; almacen_nombre: string
  cantidad: number; stock_minimo: number; unidad: string; estado: 'critico' | 'agotado'
}
/**
 * Logística: requerimiento que espera su acción. De un área: por aprobar (aprobado, sale de la campanita).
 * Del almacén: nuevo, por enviar al proveedor (cuando todo se envía desde su RL, sale de la campanita).
 */
export type AvisoRequerimiento = {
  id: string; numero: string; local_codigo: string; area_nombre: string | null; solicitante: string
  prioridad: string; estado: 'solicitado' | 'aprobado' | 'en_cotizacion' | 'por_enviar'; items: number; horas: number; atrasado: boolean
  /** a dónde lleva el clic (la ficha del requerimiento o el RL del día) */
  href: string
}
/** Almacenes: producto que vence dentro de sus días de aviso (por defecto 30) o ya venció con saldo */
export type AvisoVence = { id: string; producto_id: string; producto: string; almacen: string; fecha_vencimiento: string; dias_para_vencer: number; dias_aviso: number
  cantidad: number; unidad: string; fifo: boolean; estado: string }
/** Logística: lo que toca en su calendario (sale los días de aviso antes, por defecto 1, y el mismo día) */
export type AvisoAgenda = { id: string; fecha: string; tipo: TipoActividad; titulo: string; detalle: string | null; dias: number }
export type Avisos =
  | { tipo: 'stock'; total: number; items: AlertaStock[]; vencen: AvisoVence[] }
  | { tipo: 'requerimientos'; total: number; items: AvisoRequerimiento[]; agenda: AvisoAgenda[] }

const n = (v: number) => Number(v).toLocaleString('es-PE', { maximumFractionDigits: 2 })
const hace = (h: number) => (h < 1 ? 'hace menos de 1 h' : h < 48 ? `hace ${Math.floor(h)} h` : `hace ${Math.floor(h / 24)} días`)
/** Clave de un aviso: si cambia (otro requerimiento, otro estado, se agotó), vuelve a contarse como nuevo */
const claveDe = (avisos: Avisos, i: number) => avisos.tipo === 'requerimientos'
  ? `${avisos.items[i].id}:${avisos.items[i].estado}`
  : `${avisos.items[i].producto_id}:${avisos.items[i].almacen_nombre}:${avisos.items[i].estado}`
const GUARDADO = (tipo: string) => `campana-vistos:${tipo}`

/** Avisos ya vistos en este navegador (localStorage), leídos como fuente externa: sin efecto ni render extra. */
const avisarCambio = new Set<() => void>()
function suscribir(cb: () => void) {
  avisarCambio.add(cb)
  window.addEventListener('storage', cb)   // otra pestaña los marcó como vistos
  return () => { avisarCambio.delete(cb); window.removeEventListener('storage', cb) }
}
function leerVistos(tipo: string) {
  try { return localStorage.getItem(GUARDADO(tipo)) ?? '[]' } catch { return '[]' }
}
function guardarVistos(tipo: string, claves: string[]) {
  try { localStorage.setItem(GUARDADO(tipo), JSON.stringify(claves)) } catch { /* sin almacenamiento: solo esta vez */ }
  avisarCambio.forEach((cb) => cb())
}

const Punto = ({ codigo }: { codigo: string }) => <span className={cn('size-1.5 shrink-0 rounded-full', codigo === 'LF' ? 'bg-brand-500' : 'bg-umaru-500')} />

/**
 * Campanita. En los almacenes: productos que llegaron a su stock mínimo.
 * En Logística: requerimientos que esperan su acción y lo que toca en su calendario. Clic en uno → su ficha.
 */
export function Campana({ avisos }: { avisos: Avisos }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { total } = avisos
  const esReq = avisos.tipo === 'requerimientos'
  const agenda = avisos.tipo === 'requerimientos' ? avisos.agenda : []
  // El número rojo cuenta solo lo NUEVO: al abrir la campanita queda visto (en este navegador)
  // y vuelve a aparecer cuando llega otro aviso o uno cambia de estado.
  const claves = [...avisos.items.map((_, i) => claveDe(avisos, i)), ...(avisos.tipo === 'stock' ? avisos.vencen.map((v) => `v:${v.id}:${v.estado}`)
    // el mismo día vuelve a contarse como nuevo, aunque ya se haya visto antes
    : avisos.agenda.map((a) => `c:${a.id}:${a.fecha}:${a.dias === 0 ? 'hoy' : 'antes'}`))]
  // en el servidor (null) aún no se sabe qué vio: no se muestra número hasta leerlo en el navegador
  const guardados = useSyncExternalStore(suscribir, () => leerVistos(avisos.tipo), () => null)
  const vistos = useMemo(() => {
    if (guardados === null) return null
    try { return new Set(JSON.parse(guardados) as string[]) } catch { return new Set<string>() }
  }, [guardados])
  const nuevos = vistos ? claves.filter((c) => !vistos.has(c)).length : 0
  function abrir() {
    setOpen((o) => !o)
    // se guardan solo los avisos vigentes: lo ya atendido no ocupa espacio
    guardarVistos(avisos.tipo, claves)
  }

  useCerrarFuera(ref, open, () => setOpen(false), { escape: true })


  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={abrir} aria-haspopup="dialog" aria-expanded={open}
        aria-label={agenda.length ? `${agenda.length} del calendario y ${total} requerimientos por atender` : total ? (esReq ? `${total} ${total === 1 ? 'requerimiento' : 'requerimientos'} por atender` : `${total} productos por acabarse`) : 'Sin avisos'}
        className={cn('group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13.5px] font-medium transition-colors',
          open ? 'bg-[#3a3431] text-white' : 'text-white/65 hover:bg-white/[0.05] hover:text-white')}>
        <Bell className="size-[17px] shrink-0 text-white/45 group-hover:text-white/80" aria-hidden />
        <span className="flex-1">Avisos</span>
        {nuevos > 0 && (
          <span className="grid h-[19px] min-w-[19px] place-items-center rounded-full bg-brand-600 px-1.5 text-[10.5px] leading-none font-bold text-white tabular">
            {nuevos > 99 ? '99+' : nuevos}
          </span>
        )}
      </button>

      {open && (
        <div role="dialog" aria-label={esReq ? 'Avisos de Logística' : 'Avisos de stock'}
          className="fixed inset-x-3 bottom-24 z-50 overflow-hidden rounded-xl border border-line bg-white text-ink-900 shadow-xl lg:absolute lg:inset-x-auto lg:bottom-0 lg:left-full lg:ml-3 lg:w-[400px]">
          <div className="border-b border-line px-4 py-3">
            <p className="text-sm font-semibold">{esReq ? (agenda.length ? 'Avisos' : 'Requerimientos por atender') : 'Avisos del almacén'}</p>
            <p className="text-xs text-muted">
              {avisos.tipo === 'requerimientos'
                ? total ? `${total} por atender: los nuevos del almacén y los de áreas por aprobar.` : 'No hay requerimientos por atender.'
                : total ? [[total - avisos.vencen.length, 'por acabarse (llegaron a su mínimo)'], [avisos.vencen.length, 'vencen pronto']].filter(([c]) => Number(c) > 0).map(([c, t]) => `${c} ${t}`).join(' · ') + '.'
                : 'Ningún producto está por debajo de su mínimo ni por vencer.'}
            </p>
          </div>

          {agenda.length > 0 && (
            <div className="border-b border-line">
              <p className="bg-canvas px-4 py-1.5 text-xs font-bold tracking-wide text-muted uppercase">Calendario</p>
              <ul className="max-h-56 divide-y divide-line overflow-y-auto">
                {agenda.map((a) => (
                  <li key={a.id}>
                    <Link href={`/calendario?mes=${a.fecha.slice(0, 7)}&dia=${a.fecha}`} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2 transition-colors hover:bg-canvas">
                      <span className={cn('size-2.5 shrink-0 rounded-full', TIPOS_ACTIVIDAD[a.tipo].punto)} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{a.titulo}</span>
                        <span className="block text-xs text-muted">{fmtDate(a.fecha)}{a.detalle ? ` · ${a.detalle}` : ''}</span>
                      </span>
                      <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-bold', a.dias === 0 ? 'bg-brand-50 text-brand-700' : 'bg-amber-50 text-amber-700')}>
                        {a.dias === 0 ? 'Hoy' : a.dias === 1 ? 'Mañana' : `En ${a.dias} días`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {avisos.tipo === 'stock' && avisos.vencen.length > 0 && (
            <div className="border-b border-line">
              <p className="bg-canvas px-4 py-1.5 text-xs font-bold tracking-wide text-muted uppercase">Por vencer</p>
              <ul className="max-h-48 divide-y divide-line overflow-y-auto">
                {avisos.vencen.map((v) => (
                  <li key={v.id}>
                    {/* FIFO: sus lotes; sin FIFO: la ficha, donde se pone la nueva fecha cuando llega mercadería */}
                    <Link href={v.fifo ? '/inventario/lotes' : `/productos/${v.producto_id}`} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2 transition-colors hover:bg-canvas">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{v.producto}</span>
                        <span className="text-xs text-muted">{v.almacen} · quedan {n(v.cantidad)} {v.unidad} · aviso a {v.dias_aviso} días</span>
                      </span>
                      <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-bold', v.dias_para_vencer < 0 ? 'bg-brand-50 text-brand-700' : 'bg-amber-50 text-amber-700')}>
                        {v.dias_para_vencer < 0 ? 'Vencido' : v.dias_para_vencer === 0 ? 'Vence hoy' : `Vence en ${v.dias_para_vencer} d`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {avisos.items.length ? (
            <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
              {avisos.tipo === 'requerimientos' ? avisos.items.map((r) => (
                <li key={r.id}>
                  <Link href={r.href} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-canvas">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-canvas text-ink-700"><ClipboardCheck className="size-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{r.numero} · {r.area_nombre ?? r.solicitante}</span>
                      <span className="flex items-center gap-1.5 text-xs text-muted">
                        <Punto codigo={r.local_codigo} />
                        <span className="truncate">{r.items} {r.estado === 'por_enviar' ? (r.items === 1 ? 'producto' : 'productos') : r.items === 1 ? 'bien' : 'bienes'} · {hace(r.horas)}{r.prioridad === 'urgente' || r.prioridad === 'alta' ? ` · prioridad ${r.prioridad}` : ''}</span>
                      </span>
                    </span>
                    <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-bold',
                      r.estado === 'por_enviar' ? 'bg-sky-50 text-sky-700'
                        : r.estado === 'solicitado' ? (r.atrasado ? 'bg-brand-50 text-brand-700' : 'bg-amber-50 text-amber-700') : 'bg-canvas text-ink-700')}>
                      {r.estado === 'por_enviar' ? 'Nuevo · por enviar' : r.estado === 'solicitado' ? (r.atrasado ? 'Aprobar (+24 h)' : 'Por aprobar') : r.estado === 'aprobado' ? 'Cotizar o comprar' : 'En cotización'}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-subtle" />
                  </Link>
                </li>
              )) : avisos.items.map((a) => (
                <li key={a.producto_id + a.almacen_nombre}>
                  <Link href={`/productos/${a.producto_id}`} onClick={() => setOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-canvas">
                    <ProductoFoto src={a.imagen_url} alt={a.nombre} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{a.nombre}</span>
                      <span className="flex items-center gap-1.5 text-xs text-muted">
                        <Punto codigo={a.local_codigo} />
                        {a.local_codigo === 'LF' ? 'Las Flores' : 'Umaru'} · quedan <b className="text-ink-900 tabular">{n(a.cantidad)} {a.unidad}</b> · mín. {n(a.stock_minimo)}
                      </span>
                    </span>
                    <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-bold',
                      a.estado === 'agotado' ? 'bg-brand-50 text-brand-700' : 'bg-amber-50 text-amber-700')}>
                      {a.estado === 'agotado' ? 'Agotado' : 'Por acabarse'}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-subtle" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : agenda.length || (avisos.tipo === 'stock' && avisos.vencen.length) ? null : (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-muted">
              <PackageCheck className="size-8 text-leaf-600" /> Todo en orden
            </div>
          )}

          {(esReq ? total > 0 : avisos.items.length > 0) && (
            <Link href={esReq ? '/requerimientos' : '/inventario?alerta=1'} onClick={() => setOpen(false)}
              className="block border-t border-line px-4 py-2.5 text-center text-sm font-semibold text-brand-600 hover:bg-brand-50">
              {esReq ? 'Ver los requerimientos' : 'Ver los productos por acabarse en Stock'}
            </Link>
          )}
        </div>
      )}
    </div>
  )
}
