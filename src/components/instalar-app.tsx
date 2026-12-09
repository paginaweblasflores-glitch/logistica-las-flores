'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { CheckCircle2, Download, EllipsisVertical, Share, SquarePlus } from 'lucide-react'
import { btnClass } from '@/components/ui'

/** Aviso de Chrome/Edge (Android y escritorio) que permite instalar con un botón propio */
type AvisoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

// El navegador avisa una sola vez al cargar la página: se guarda aquí para usarlo después en «Mi cuenta»
let aviso: AvisoInstalar | null = null
let recienInstalada = false
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())
const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f) } }

/** En el layout raíz: registra el service worker y guarda el aviso de instalación. */
export function RegistrarApp() {
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
    const alPoder = (e: Event) => {
      e.preventDefault()   // sin el cartel automático del navegador: se instala desde «Mi cuenta»
      aviso = e as AvisoInstalar
      avisar()
    }
    const alInstalar = () => { aviso = null; recienInstalada = true; avisar() }
    window.addEventListener('beforeinstallprompt', alPoder)
    window.addEventListener('appinstalled', alInstalar)
    return () => {
      window.removeEventListener('beforeinstallprompt', alPoder)
      window.removeEventListener('appinstalled', alInstalar)
    }
  }, [])
  return null
}

type Estado = 'cargando' | 'dentro' | 'instalada' | 'lista' | 'iphone' | 'manual'

function leerEstado(): Estado {
  if (window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone) return 'dentro'
  if (recienInstalada) return 'instalada'
  if (aviso) return 'lista'
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ? 'iphone' : 'manual'
}

/** Botón «Instalar app» con lo que corresponde a cada caso (ya instalada, iPhone, navegador que no lo permite). */
export function InstalarApp() {
  const estado = useSyncExternalStore(suscribir, leerEstado, () => 'cargando' as Estado)

  async function instalar() {
    if (!aviso) return
    await aviso.prompt()
    const { outcome } = await aviso.userChoice
    aviso = null   // el navegador no deja usar el mismo aviso dos veces
    if (outcome === 'accepted') recienInstalada = true
    avisar()
  }

  if (estado === 'cargando') return <div className="h-10" />
  if (estado === 'dentro' || estado === 'instalada') {
    return (
      <p className="flex items-start gap-2 rounded-xl bg-green-50 p-3 text-sm text-green-800">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
        {estado === 'dentro' ? 'Ya está usando Logística como aplicación.' : 'Listo: el ícono «Logística» ya está en su pantalla de inicio.'}
      </p>
    )
  }
  if (estado === 'lista') {
    return <button type="button" onClick={instalar} className={btnClass()}><Download className="size-4" /> Instalar app</button>
  }
  if (estado === 'iphone') {
    return (
      <div className="space-y-2 text-sm">
        <p className="text-muted">En iPhone se instala desde Safari:</p>
        <ol className="space-y-1.5">
          <li>1. Toque <b>Compartir</b> <Share className="inline size-4" /> (abajo).</li>
          <li>2. Toque <b>Agregar a inicio</b> <SquarePlus className="inline size-4" /> y luego <b>Agregar</b>.</li>
        </ol>
      </div>
    )
  }
  return (
    <div className="space-y-2 text-sm">
      <p className="text-muted">
        Este navegador no muestra el botón para instalar (o la app ya está instalada en este equipo). Hágalo desde su menú:
      </p>
      <ol className="space-y-1.5">
        <li>1. Abra el sistema en <b>Google Chrome</b> (o Microsoft Edge) y toque el menú <EllipsisVertical className="inline size-4" />.</li>
        <li>2. Elija <b>Instalar aplicación</b> (o <b>Agregar a la pantalla principal</b>) y confirme.</li>
      </ol>
    </div>
  )
}
