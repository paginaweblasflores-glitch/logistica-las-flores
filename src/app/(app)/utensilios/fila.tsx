'use client'

import { Trash2 } from 'lucide-react'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { darDeBaja, ponerCantidadPrecio } from './actions'

/**
 * En la misma fila: la cantidad (si aún no la tiene) y, solo para Logística, el precio (si aún no lo tiene).
 * Ya guardada, la cantidad queda fija: se cambia con «Editar».
 */
export function CantidadPrecio({ id, nombre, cantidad, precio, enLinea }: { id: string; nombre: string; cantidad: boolean; precio: boolean; enLinea?: boolean }) {
  return (
    <ActionForm action={ponerCantidadPrecio} className={`flex items-center gap-2 ${enLinea ? 'flex-nowrap justify-end' : 'flex-wrap'}`}>
      <input type="hidden" name="id" value={id} />
      {cantidad && <input name="cantidad" type="number" inputMode="numeric" min="0" step="1" required placeholder="Cantidad"
                          aria-label={`Cantidad de ${nombre}`} className="field h-9 w-24 text-right" />}
      {precio && <input name="costo" type="number" inputMode="decimal" min="0" step="0.01" required={!cantidad} placeholder="Precio S/"
                        aria-label={`Precio de ${nombre}`} className="field h-9 w-28 text-right" />}
      <SubmitButton size="sm" listo={(d) => String(d.get(cantidad ? 'cantidad' : 'costo') ?? '').trim() !== ''}>Guardar</SubmitButton>
    </ActionForm>
  )
}

/** Dar de baja (pregunta antes). */
export function BotonBaja({ id, nombre }: { id: string; nombre: string }) {
  return (
    <ActionForm action={darDeBaja}>
      <input type="hidden" name="id" value={id} />
      <SubmitButton size="sm" variant="ghost" className="text-brand-600"
        confirm={`¿Dar de baja «${nombre}»?\nDeja de salir en la lista, el conteo y las roturas. Sus roturas ya registradas se conservan.`}>
        <Trash2 className="size-4" /><span className="sr-only">Dar de baja {nombre}</span>
      </SubmitButton>
    </ActionForm>
  )
}
