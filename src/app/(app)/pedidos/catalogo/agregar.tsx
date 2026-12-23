'use client'

import { useId, useImperativeHandle, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import type { ActionResult } from '@/lib/actions'
import { UNIDADES_PRODUCTO, type ProductoArea } from '@/lib/pedidos'
import { ActionForm } from '@/components/action-form'
import { Select } from '@/components/select'
import { SubmitButton } from '@/components/submit-button'
import { btnClass } from '@/components/ui'
import { agregarProducto, editarProducto } from '../actions'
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
export type AbrirModal = { abrir: (nombre?: string, alCrear?: (p: ProductoArea) => void) => void; editar: (p: ProductoArea) => void }

/** Producto con su unidad, nuevo o por editar (solo Logística): mientras se escribe avisa si ya hay parecidos. */
export function ModalProducto({ ref, productos }: { ref: React.Ref<AbrirModal>; productos: ProductoArea[] }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const titulo = useId()
  const [vez, setVez] = useState(0)            // cada vez que se abre, el formulario empieza vacío
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState('')
  const [editando, setEditando] = useState<ProductoArea | null>(null)
  const creado = useRef<ProductoArea | null>(null)
  const alCrear = useRef<((p: ProductoArea) => void) | undefined>(undefined)
  useImperativeHandle(ref, () => {
    const mostrar = (inicial: string, p: ProductoArea | null) => {
      setVez((n) => n + 1); setNombre(inicial); setEditando(p); setError('')
      dialogo.current?.showModal()
    }
    return {
      abrir(inicial = '', hacer) { alCrear.current = hacer; mostrar(inicial, null) },
      editar(p) { alCrear.current = undefined; mostrar(p.nombre, p) },
    }
  }, [])
  const parecidos = nombre.trim().length >= 3 && nombre !== editando?.nombre ? parecidosA(productos.filter((p) => p.id !== editando?.id), nombre) : []

  // el error se muestra en el modal: la notificación queda detrás de él
  async function guardar(previo: ActionResult, fd: FormData) {
    const r = await (editando ? editarProducto : agregarProducto)(previo, fd)
    setError(r?.error ?? '')
    creado.current = r?.id ? { id: r.id, nombre: String(fd.get('nombre')).trim().toUpperCase(), unidad: String(fd.get('unidad')) } : null
    return r
  }
  return (
    <dialog ref={dialogo} aria-labelledby={titulo} onClick={(e) => { if (e.target === dialogo.current) dialogo.current?.close() }}
      className="m-auto w-[min(440px,calc(100vw-32px))] rounded-2xl border border-line bg-white p-0 text-left text-ink-900 shadow-2xl backdrop:bg-ink-950/50">
      <ActionForm key={vez} action={guardar} onSuccess={() => { dialogo.current?.close(); if (creado.current) alCrear.current?.(creado.current) }} className="space-y-4 p-6">
        <h2 id={titulo} className="text-base font-bold">{editando ? 'Editar producto' : 'Agregar producto'}</h2>
        {editando && <input type="hidden" name="id" value={editando.id} />}
        <label className="block"><span className="label">Nombre <span className="req">*</span></span>
          <input name="nombre" required autoFocus maxLength={60} value={nombre} onChange={(e) => { setNombre(e.target.value); setError('') }} autoComplete="off" className="field uppercase" />
          {error ? <span role="alert" className="mt-1 block text-sm font-semibold text-brand-700">{error}</span>
            : parecidos.length > 0 && <span className="mt-1 block text-sm font-semibold text-amber-700">Ya hay parecidos: {parecidos.join(', ')}</span>}
        </label>
        <label className="block"><span className="label">Unidad <span className="req">*</span></span>
          <Select name="unidad" options={UNIDADES_PRODUCTO} defaultValue={editando?.unidad ?? 'KG'} required ariaLabel="Unidad" /></label>
        {!editando && <p className="rounded-lg bg-canvas px-3 py-2 text-sm">Se agrega para todas las áreas. Después solo Logística puede cambiarlo o eliminarlo.</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => dialogo.current?.close()} className={btnClass('ghost')}>Cancelar</button>
          <SubmitButton listo={(d) => {
            const n = String(d.get('nombre') ?? '').trim()
            return n.length >= 3 && !!d.get('unidad') && (!editando || n.toUpperCase() !== editando.nombre || d.get('unidad') !== editando.unidad)
          }}>{editando ? 'Guardar cambios' : 'Agregar'}</SubmitButton>
        </div>
      </ActionForm>
    </dialog>
  )
}
