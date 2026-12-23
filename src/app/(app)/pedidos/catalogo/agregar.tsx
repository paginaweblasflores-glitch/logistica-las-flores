'use client'

import { useId, useImperativeHandle, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import type { ActionResult } from '@/lib/actions'
import { UNIDADES_PRODUCTO, type ProductoArea } from '@/lib/pedidos'
import { ActionForm } from '@/components/action-form'
import { Select } from '@/components/select'
import { SubmitButton } from '@/components/submit-button'
import { btnClass } from '@/components/ui'
import { agregarProducto } from '../actions'
import { parecidosA } from '../producto-nuevo'

/** Botón del Catálogo. */
export function AgregarProducto({ productos }: { productos: ProductoArea[] }) {
  const modal = useRef<AbrirModal>(null)
  return (
    <>
      <button type="button" className={btnClass('primary')} onClick={() => modal.current?.abrir()}><Plus className="size-4" /> Agregar producto</button>
      <ModalProducto ref={modal} productos={productos} />
    </>
  )
}

/** `alCrear`: qué hacer con el producto ya guardado (en Pedido, pasa a la lista) */
export type AbrirModal = { abrir: (nombre?: string, alCrear?: (p: ProductoArea) => void) => void }

/** Producto nuevo con su unidad: mientras se escribe avisa si ya hay parecidos (después nadie lo cambia ni lo borra). */
export function ModalProducto({ ref, productos }: { ref: React.Ref<AbrirModal>; productos: ProductoArea[] }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const titulo = useId()
  const [vez, setVez] = useState(0)            // cada vez que se abre, el formulario empieza vacío
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState('')
  const creado = useRef<ProductoArea | null>(null)
  const alCrear = useRef<((p: ProductoArea) => void) | undefined>(undefined)
  useImperativeHandle(ref, () => ({ abrir(inicial = '', hacer) {
    alCrear.current = hacer
    setVez((n) => n + 1); setNombre(inicial); setError('')
    dialogo.current?.showModal()
  } }), [])
  const parecidos = nombre.trim().length >= 3 ? parecidosA(productos, nombre) : []

  // el error se muestra en el modal: la notificación queda detrás de él
  async function guardar(previo: ActionResult, fd: FormData) {
    const r = await agregarProducto(previo, fd)
    setError(r?.error ?? '')
    creado.current = r?.id ? { id: r.id, nombre: String(fd.get('nombre')).trim().toUpperCase(), unidad: String(fd.get('unidad')) } : null
    return r
  }
  return (
    <dialog ref={dialogo} aria-labelledby={titulo} onClick={(e) => { if (e.target === dialogo.current) dialogo.current?.close() }}
      className="m-auto w-[min(440px,calc(100vw-32px))] rounded-2xl border border-line bg-white p-0 text-left text-ink-900 shadow-2xl backdrop:bg-ink-950/50">
      <ActionForm key={vez} action={guardar} onSuccess={() => { dialogo.current?.close(); if (creado.current) alCrear.current?.(creado.current) }} className="space-y-4 p-6">
        <h2 id={titulo} className="text-base font-bold">Agregar producto</h2>
        <label className="block"><span className="label">Nombre <span className="req">*</span></span>
          <input name="nombre" required autoFocus maxLength={60} value={nombre} onChange={(e) => { setNombre(e.target.value); setError('') }} autoComplete="off" className="field uppercase" />
          {error ? <span role="alert" className="mt-1 block text-sm font-semibold text-brand-700">{error}</span>
            : parecidos.length > 0 && <span className="mt-1 block text-sm font-semibold text-amber-700">Ya hay parecidos: {parecidos.join(', ')}</span>}
        </label>
        <label className="block"><span className="label">Unidad <span className="req">*</span></span>
          <Select name="unidad" options={UNIDADES_PRODUCTO} defaultValue="KG" required ariaLabel="Unidad" /></label>
        <p className="rounded-lg bg-canvas px-3 py-2 text-sm">Se agrega para todas las áreas. Después no se puede cambiar ni borrar.</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => dialogo.current?.close()} className={btnClass('ghost')}>Cancelar</button>
          <SubmitButton listo={(d) => String(d.get('nombre') ?? '').trim().length >= 3 && !!d.get('unidad')}>Agregar</SubmitButton>
        </div>
      </ActionForm>
    </dialog>
  )
}
