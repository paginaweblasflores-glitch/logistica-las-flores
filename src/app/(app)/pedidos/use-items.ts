'use client'

import { useState } from 'react'
import { claveItem, totalDe, type ItemPedido } from '@/lib/pedidos'

/** Los productos del pedido en pantalla: al guardar una fila cambia solo esa fila y las sumas, sin recargar la página. */
export function useItems(iniciales: ItemPedido[]) {
  const [items, setItems] = useState(iniciales)
  const [previos, setPrevios] = useState(iniciales)
  // llegaron datos nuevos del servidor (otro día, o lo que registró otra persona)
  if (iniciales !== previos) { setPrevios(iniciales); setItems(iniciales) }
  const cambiar = (item: ItemPedido, datos: Partial<ItemPedido>) => setItems((xs) => xs.map((x) => {
    if (claveItem(x) !== claveItem(item)) return x
    const y = { ...x, ...datos }
    return { ...y, total: totalDe(y) }
  }))
  return [items, cambiar] as const
}
