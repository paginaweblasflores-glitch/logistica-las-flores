'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { UNIDADES, type ProductoArea } from '@/lib/pedidos'
import { ActionForm } from '@/components/action-form'
import { Select } from '@/components/select'
import { SubmitButton } from '@/components/submit-button'
import { agregarProducto } from '../../actions'
import { avisoProductoNuevo } from '../../producto-nuevo'

export function FormularioProducto({ productos }: { productos: ProductoArea[] }) {
  const router = useRouter()
  const [nombre, setNombre] = useState('')
  return (
    <ActionForm action={agregarProducto} onSuccess={() => router.push('/pedidos/catalogo')} className="card max-w-xl space-y-4 p-5">
      <label className="block">
        <span className="label">Nombre *</span>
        <input name="nombre" required maxLength={60} value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="off" className="field uppercase" />
      </label>
      <label className="block">
        <span className="label">Unidad *</span>
        <Select name="unidad" options={UNIDADES} defaultValue="KG" required ariaLabel="Unidad" />
      </label>
      <div className="flex justify-end border-t border-line pt-4">
        <SubmitButton confirm={avisoProductoNuevo(productos, nombre)}
          listo={(d) => String(d.get('nombre') ?? '').trim().length >= 3 && !!d.get('unidad')}>Agregar producto</SubmitButton>
      </div>
    </ActionForm>
  )
}
