import { AvisoStockDia, estadoStockDia } from '@/components/aviso-stock-dia'
import { getAlmacenes } from '@/lib/queries'
import { ElegirAlmacen } from '@/components/elegir-almacen'
import { getAmbito, getAlmacenActivo, soloConsulta, claveBorrador } from '@/lib/session'
import { PageHeader, Section } from '@/components/ui'
import { Select } from '@/components/select'
import { ActionForm } from '@/components/action-form'
import { SubmitButton } from '@/components/submit-button'
import { TrasladoLineas } from './lineas'
import { enviarTraspaso } from '../actions'
import { ahoraLima } from '@/lib/format'
import { Borrador } from '@/components/borrador'

export const metadata = { title: 'Nuevo traspaso' }

/** «Almacén 01 — Hotel Umaru» → «Hotel Umaru» */
const negocioDe = (almacen: string) => (almacen.includes(' — ') ? almacen.split(' — ').pop()! : almacen.replace(/^Almac[eé]n\s+/i, ''))

export default async function NuevoTrasladoPage() {
  void estadoStockDia()   // precarga: el aviso del stock del día se consulta junto con lo demás
  const { local } = await getAmbito()
  // traspasos entre almacenes: el otro almacén del mismo negocio (interno) o el almacén del otro negocio
  // una sola consulta: todos los almacenes; los de origen son los del negocio elegido
  const todos = await getAlmacenes(null, ['almacen'])
  const origenes = local?.id ? todos.filter((a) => a.local_id === local.id) : todos
  const ahora = ahoraLima()
  const sel = await getAlmacenActivo()   // sale del almacén elegido arriba; puede ir al otro almacén (traspaso interno) o al otro negocio
  // «Va a»: los otros almacenes del mismo negocio, y el otro negocio como una sola opción (el sistema pone cada
  // producto en el almacén donde ya está; lo que no tenga, lo ubica quien recibe)
  const miLocal = local?.id ?? (origenes.length === 1 ? origenes[0].local_id : null)
  const destinos = miLocal
    ? [...todos.filter((a) => a.local_id === miLocal && a.id !== sel.id),
       ...[...new Set(todos.filter((a) => a.local_id !== miLocal).map((a) => a.local_id))].map((loc) => {
         const a = todos.find((x) => x.local_id === loc)!
         return { id: a.id, nombre: `${negocioDe(a.nombre)} (otro negocio)` }
       })]
    : todos.filter((a) => a.id !== sel.id)
  if (soloConsulta(sel)) return <ElegirAlmacen titulo="Nuevo traspaso" volver={{ href: '/traslados', label: 'Traspasos' }} />
  return (
    <>
      <PageHeader title={`Nuevo traspaso${sel.actual ? ` · ${sel.actual.corto}` : ''}`} back={{ href: '/traslados', label: 'Traspasos' }} />
      <AvisoStockDia compacto />
      <ActionForm action={enviarTraspaso} className="space-y-5">
        <Borrador clave={await claveBorrador('traspaso', 'nuevo')}>
        {/* mismo orden que Entradas y Salidas: primero a dónde va y quién recibe, luego los productos */}
        <Section title="Datos del traspaso">
          <div className="grid gap-4 md:grid-cols-3">
            {/* sale del almacén elegido en el menú (ya lo dice el título) */}
            {sel.actual
              ? <input type="hidden" name="origen" value={sel.actual.id} />
              : <label><span className="label">Sale de <span className="req">*</span></span><Select name="origen" options={origenes} required defaultValue={origenes.length === 1 ? origenes[0].id : undefined} placeholder="Seleccione…" /></label>}
            <label><span className="label">Va a <span className="req">*</span></span><Select name="destino" options={destinos} required placeholder="Elija a dónde va…" /></label>
            {/* una sola firma: la de quien recibe (su nombre sale en el ticket y en el PDF) */}
            <label><span className="label">Entregado a <span className="req">*</span></span><input name="recibe" required className="field" placeholder="Nombre de quien recibe" /></label>
            <label><span className="label">Fecha y hora</span><input type="datetime-local" name="fecha" defaultValue={ahora} className="field" /><input type="hidden" name="fecha_inicial" value={ahora} /></label>
          </div>
          <label className="mt-4 block"><span className="label">Motivo <span className="font-normal normal-case text-subtle">(opcional)</span></span><input name="motivo" className="field" placeholder="Reposición, préstamo, evento…" /></label>
        </Section>
        <Section title="Productos">
          <TrasladoLineas almacenId={sel.id} />
        </Section>
        <div className="flex justify-end"><SubmitButton confirm="¿Enviar el traspaso? La mercadería saldrá de su almacén.">Enviar traspaso</SubmitButton></div>
        </Borrador>
      </ActionForm>
    </>
  )
}
