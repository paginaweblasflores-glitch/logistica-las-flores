import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { Select } from '@/components/select'
import { Section } from '@/components/ui'
import { ComboInput } from '@/components/combo-input'
import { COMPROBANTES, MEDIOS_PEDIDO } from '@/lib/proveedor-tipo'
import { guardarProveedor } from './actions'

export type Proveedor = {
  id?: string; fecha_registro?: string; razon_social?: string; subcategoria?: string | null; comprobante?: string | null
  ruc?: string | null; emite_guia?: boolean; contacto?: string | null; telefono?: string | null
  dni?: string | null; direccion?: string | null; forma_pedido?: string | null
}

/** Los datos del Excel «BASE DE DATOS PROVEEDORES», más DNI, dirección fiscal y medio de pedido */
export function ProveedorForm({ p = {} }: { p?: Proveedor }) {
  const f = (label: string, name: keyof Proveedor, extra: React.InputHTMLAttributes<HTMLInputElement> = {}, span = '') => (
    <label className={span}><span className="label">{label}</span>
      <input name={name} defaultValue={(p[name] as string | null | undefined) ?? ''} className="field" {...extra} /></label>
  )
  // tres filas: fecha · empresa · descripción / comprobante · RUC · DNI · guía · contacto / dirección · teléfono · medio de pedido · guardar
  const campos = (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
      {f('Fecha', 'fecha_registro', { type: 'date' })}
      {f('Empresa / proveedor *', 'razon_social', { required: true }, 'lg:col-span-3')}
      {f('Descripción del producto', 'subcategoria', { placeholder: 'Pollo, limpieza…' }, 'lg:col-span-2')}
      <label><span className="label">Comprobante</span>
        <Select name="comprobante" options={COMPROBANTES} defaultValue={p.comprobante ?? ''} placeholder="—" /></label>
      {f('RUC del proveedor', 'ruc', { inputMode: 'numeric', maxLength: 11, pattern: '\\d{11}' })}
      {f('DNI', 'dni', { inputMode: 'numeric', maxLength: 8, pattern: '\\d{8}' })}
      <label><span className="label">Guía</span>
        <Select name="emite_guia" options={[{ id: 'si', nombre: 'Sí' }, { id: 'no', nombre: 'No' }]} defaultValue={p.emite_guia ? 'si' : 'no'} /></label>
      {f('Nombre del proveedor', 'contacto', {}, 'lg:col-span-2')}
      {f('Dirección fiscal', 'direccion', {}, 'lg:col-span-3')}
      {f('Teléfono', 'telefono', { inputMode: 'tel' })}
      <label><span className="label">Medio de pedido</span>
        <ComboInput name="forma_pedido" opciones={MEDIOS_PEDIDO} defaultValue={p.forma_pedido} placeholder="WhatsApp, página web…" /></label>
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
