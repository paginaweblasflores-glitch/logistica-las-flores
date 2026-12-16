import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { Select } from '@/components/select'
import { Section } from '@/components/ui'
import { COMPROBANTES } from '@/lib/proveedor-tipo'
import { guardarProveedor } from './actions'

export type Proveedor = {
  id?: string; fecha_registro?: string; razon_social?: string; subcategoria?: string | null; comprobante?: string | null
  ruc?: string | null; emite_guia?: boolean; contacto?: string | null; telefono?: string | null
}

/** Solo los datos del Excel «BASE DE DATOS PROVEEDORES» */
export function ProveedorForm({ p = {} }: { p?: Proveedor }) {
  const f = (label: string, name: keyof Proveedor, extra: React.InputHTMLAttributes<HTMLInputElement> = {}, span = '') => (
    <label className={span}><span className="label">{label}</span>
      <input name={name} defaultValue={(p[name] as string | null | undefined) ?? ''} className="field" {...extra} /></label>
  )
  // dos filas cortas: fecha · empresa · descripción / comprobante · RUC · guía · contacto · teléfono · guardar
  const campos = (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
      {f('Fecha', 'fecha_registro', { type: 'date' })}
      {f('Empresa / proveedor *', 'razon_social', { required: true }, 'lg:col-span-3')}
      {f('Descripción del producto', 'subcategoria', { placeholder: 'Pollo, limpieza…' }, 'lg:col-span-2')}
      <label><span className="label">Comprobante</span>
        <Select name="comprobante" options={COMPROBANTES} defaultValue={p.comprobante ?? ''} placeholder="—" /></label>
      {f('RUC del proveedor', 'ruc', { inputMode: 'numeric', maxLength: 11, pattern: '\\d{11}' })}
      <label><span className="label">Guía</span>
        <Select name="emite_guia" options={[{ id: 'si', nombre: 'Sí' }, { id: 'no', nombre: 'No' }]} defaultValue={p.emite_guia ? 'si' : 'no'} /></label>
      {f('Nombre del proveedor', 'contacto')}
      {f('Teléfono', 'telefono', { inputMode: 'tel' })}
      <div className="flex items-end">
        <SubmitButton className="w-full" soloConCambios={!!p.id}>{p.id ? 'Guardar cambios' : 'Registrar proveedor'}</SubmitButton>
      </div>
    </div>
  )
  return (
    <ActionForm action={guardarProveedor}>
      {p.id && <input type="hidden" name="id" value={p.id} />}
      {p.id ? campos : <Section title="Datos del proveedor">{campos}</Section>}
    </ActionForm>
  )
}
