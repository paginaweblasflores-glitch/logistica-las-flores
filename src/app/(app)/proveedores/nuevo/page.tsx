import { hoyLima } from '@/lib/format'
import { PageHeader } from '@/components/ui'
import { ProveedorForm } from '../form'

export const metadata = { title: 'Nuevo proveedor' }

export default function NuevoProveedorPage() {
  return (
    <>
      <PageHeader title="Nuevo proveedor" back={{ href: '/proveedores', label: 'Proveedores' }} />
      <ProveedorForm p={{ fecha_registro: hoyLima() }} />
    </>
  )
}
