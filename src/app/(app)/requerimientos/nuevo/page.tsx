import { getAmbito, getPanel, claveBorrador } from '@/lib/session'
import { getAreas, getLocalesOpc } from '@/lib/queries'
import { PageHeader, Section } from '@/components/ui'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { ReqLineas } from './lineas'
import { NegocioArea, SolicitanteFirma } from './campos'
import { crearRequerimiento } from '../actions'
import { NuevoRequerimientoAlmacen } from './almacen'
import { Select } from '@/components/select'
import { Borrador } from '@/components/borrador'

export const metadata = { title: 'Nuevo requerimiento' }

export default async function NuevoRequerimientoPage() {
  // el almacén hace SU requerimiento (lista para reponer stock), distinto al de los jefes de área
  const panel = await getPanel()
  if (panel === 'almacen') return <NuevoRequerimientoAlmacen />
  const [{ local }, locales, areas] = await Promise.all([getAmbito(), getLocalesOpc(), getAreas()])
  return (
    <>
      <PageHeader title="Solicitud de requerimiento de bienes y materiales" back={{ href: '/requerimientos', label: 'Requerimientos' }}
        description={panel === 'area' ? 'Llene la solicitud, fírmela y envíela a Logística. Podrá ver aquí si fue aprobada.' : undefined} />
      <ActionForm action={crearRequerimiento} className="space-y-5">
        <Borrador clave={await claveBorrador('req', 'area')}>
        <Section title="Solicitud de requerimiento">
          {/* orden estándar: productos → datos → observación */}
          <div className="mb-6"><ReqLineas /></div>
          <div className="grid gap-4 md:grid-cols-3">
            <NegocioArea locales={locales} areas={areas} localDefault={panel === 'area' ? undefined : local?.id} />
            {/* nombre, cargo y, al final, «Firmar» (toma el nombre escrito) */}
            <SolicitanteFirma />
            <label><span className="label">Prioridad</span>
              <Select name="prioridad" defaultValue="normal" required options={[{ id: 'baja', nombre: 'Baja' }, { id: 'normal', nombre: 'Normal' }, { id: 'alta', nombre: 'Alta' }, { id: 'urgente', nombre: 'Urgente' }]} />
            </label>
          </div>
          <label className="mt-4 block"><span className="label">Observación general <span className="font-normal normal-case text-subtle">(opcional)</span></span><input name="observacion" className="field" /></label>
        </Section>
        <div className="flex justify-end"><SubmitButton confirm="¿Enviar el requerimiento a Logística?">Enviar a Logística</SubmitButton></div>
        </Borrador>
      </ActionForm>
    </>
  )
}
