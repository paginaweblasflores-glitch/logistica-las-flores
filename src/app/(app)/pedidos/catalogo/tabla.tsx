'use client'

import { useRef, useState, useTransition } from 'react'
import { Package, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { nombreUnidad, type ProductoArea } from '@/lib/pedidos'
import { ConfirmarDialogo } from '@/components/submit-button'
import { Buscador } from '@/components/buscador'
import { btnClass, EmptyState, Section, Table, Td, Th } from '@/components/ui'
import { fmtInt } from '@/lib/format'
import { contiene } from '@/lib/texto'
import { useBusqueda } from '@/lib/use-en-direccion'
import { eliminarProducto } from '../actions'
import { ModalProducto, type AbrirModal } from './agregar'

/** El catálogo con su buscador. */
export function ListaCatalogo({ todos, editable }: { todos: ProductoArea[]; editable: boolean }) {
  const [q, setQ] = useBusqueda()
  const productos = todos.filter((p) => contiene(p.nombre, q))
  return (
    <Section icon={Package} title="Productos" stats={[{ label: 'Productos', value: fmtInt(productos.length) }]} bodyClassName="p-0"
      actions={<Buscador valor={q} onChange={setQ} placeholder="Buscar producto" />}>
      {productos.length ? <TablaCatalogo productos={productos} todos={todos} editable={editable} />
        : <EmptyState title={todos.length ? 'Sin coincidencias' : 'Sin productos'} />}
    </Section>
  )
}

/** `editable` (Logística): editar y eliminar; el cambio vale para todas las áreas. */
function TablaCatalogo({ productos, todos, editable }: { productos: ProductoArea[]; todos: ProductoArea[]; editable: boolean }) {
  const modal = useRef<AbrirModal>(null)
  const dialogo = useRef<HTMLDialogElement>(null)
  const [quitar, setQuitar] = useState<ProductoArea | null>(null)
  const [quitando, empezar] = useTransition()

  function eliminar() {
    if (!quitar) return
    empezar(async () => {
      const r = await eliminarProducto(quitar.id)
      dialogo.current?.close()
      if (r?.error) toast.error(r.error)
      else toast.success(`«${quitar.nombre}» eliminado del catálogo.`)
    })
  }

  return (
    <>
      <Table>
        <thead><tr><Th className="w-14">Ítem</Th><Th>Producto</Th><Th>Unidad</Th>{editable && <Th />}</tr></thead>
        <tbody>{productos.map((p, i) => (
          <tr key={p.id}>
            <Td className="text-muted tabular">{i + 1}</Td><Td className="font-semibold">{p.nombre}</Td><Td>{nombreUnidad(p.unidad)}</Td>
            {editable && (
              <Td right className="whitespace-nowrap">
                <button type="button" onClick={() => modal.current?.editar(p)} aria-label={`Editar ${p.nombre}`} className="px-2 py-1.5 text-xs font-semibold text-brand-600">Editar</button>
                <button type="button" onClick={() => { setQuitar(p); dialogo.current?.showModal() }} title={`Eliminar ${p.nombre}`} className={`${btnClass('ghost', 'sm')} text-brand-600`}>
                  <Trash2 className="size-4" /><span className="sr-only">Eliminar {p.nombre}</span>
                </button>
              </Td>
            )}
          </tr>
        ))}</tbody>
      </Table>
      {editable && <>
        <ModalProducto ref={modal} productos={todos} />
        <ConfirmarDialogo ref={dialogo} peligro ocupado={quitando} onAceptar={eliminar} aceptarTexto="Eliminar"
          mensaje={`¿Eliminar «${quitar?.nombre ?? ''}» del catálogo?\nNinguna área podrá pedirlo. Lo ya pedido y comprado se conserva.`} />
      </>}
    </>
  )
}
