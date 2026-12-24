import { createClient } from '@/lib/supabase/server'
import { getPanel } from '@/lib/session'
import { ListaProveedores, type FilaProveedor } from './tabla'

export const metadata = { title: 'Proveedores' }

/** Todos los proveedores activos (los eliminados con historial quedan inactivos): se busca y se filtra en la misma tabla. */
export default async function ProveedoresPage() {
  const [supabase, panel] = await Promise.all([createClient(), getPanel()])
  const { data, error } = await supabase.from('proveedor')
    .select('id, ruc, dni, razon_social, nombre_comercial, subcategoria, contacto, telefono, direccion, forma_pedido, comprobante, emite_guia, es_transportista, fecha_registro')
    .eq('activo', true).order('razon_social')
  if (error) throw error
  // la contadora solo consulta
  return <ListaProveedores proveedores={data as FilaProveedor[]} puedeAgregar={panel !== 'contabilidad'} />
}
