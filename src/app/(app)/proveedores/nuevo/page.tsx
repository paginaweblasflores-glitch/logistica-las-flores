import { connection } from 'next/server'
import { hoyLima } from '@/lib/format'
import { PageHeader } from '@/components/ui'
import { ProveedorForm } from '../form'

export const metadata = { title: 'Nuevo proveedor' }

export default async function NuevoProveedorPage() {
  // la fecha de hoy se calcula al abrir (no al compilar)
  await connection()
  return (
    <>
      <PageHeader title="Nuevo proveedor" back={{ href: '/proveedores', label: 'Proveedores' }} />
      <ProveedorForm p={{ fecha_registro: hoyLima() }} />
    </>
  )
}
