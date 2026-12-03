'use client'

import { useEffect } from 'react'

/**
 * En todo el sistema, en los campos de número (cantidad, precio, mínimo, días…):
 *  · al entrar se selecciona lo escrito: se reemplaza tecleando sin borrar el 0 de antes;
 *  · la cantidad solo cambia escribiéndola: ni la rueda del mouse ni las flechas ↑ ↓ del teclado la suben o bajan
 *    sin querer (así se pasó una salida de 24 a 96). Las flechitas del campo se ocultan en globals.css.
 * Un solo oyente para todos los formularios.
 */
export function SeleccionarNumeros() {
  useEffect(() => {
    const esNumero = (el: EventTarget | null): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === 'number'
    const alEntrar = (e: FocusEvent) => {
      const el = e.target
      if (!(el instanceof HTMLInputElement) || el.readOnly || el.disabled) return
      if (!(el.type === 'number' || el.inputMode === 'decimal' || el.inputMode === 'numeric')) return
      el.select()
      // algunos navegadores quitan la selección al soltar el clic: ese primer soltar no la cambia
      el.addEventListener('mouseup', (m) => m.preventDefault(), { once: true })
    }
    // la rueda sobre el campo que se está escribiendo: sale del campo (la página baja normal y el número no cambia)
    const alRodar = (e: WheelEvent) => { if (esNumero(e.target) && e.target === document.activeElement) e.target.blur() }
    const alTeclear = (e: KeyboardEvent) => { if (esNumero(e.target) && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) e.preventDefault() }
    document.addEventListener('focusin', alEntrar)
    document.addEventListener('wheel', alRodar, { passive: true })
    document.addEventListener('keydown', alTeclear)
    return () => {
      document.removeEventListener('focusin', alEntrar)
      document.removeEventListener('wheel', alRodar)
      document.removeEventListener('keydown', alTeclear)
    }
  }, [])
  return null
}
