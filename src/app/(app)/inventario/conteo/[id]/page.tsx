import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getLocales, getPanel } from '@/lib/session'
import { PageHeader, Badge } from '@/components/ui'
import { PrintButton } from '@/components/print-button'
import { DocumentoConteo, SELECT_DETALLE, type ConteoDoc, type Negocio } from '../conteo-logistica'

export const metadata = { title: 'Conteo' }

/** Un conteo del historial: la tabla con lo contado, las diferencias y el descuento, para revisar o imprimir */
export default async function ConteoDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [panel, locales, supabase] = await Promise.all([getPanel(), getLocales(), createClient()])
  if (panel !== 'logistica') notFound()
  const { data } = await supabase.from('conteo')
    .select(`id, numero, almacen_id, fecha, hora, estado, responsable_nombre, local_id, almacen:almacen_id(nombre), local:local_id(codigo, oc_aprobado_por, oc_elaborado_por), conteo_detalle(${SELECT_DETALLE})`)
    .eq('id', id).maybeSingle()
  if (!data) notFound()
  const c = data as unknown as ConteoDoc & { local_id: string; local: Negocio }
  return (
    <>
      <PageHeader title={`Conteo ${c.numero}`} back={{ href: '/inventario/conteo', label: 'Conteo' }}
        actions={<>{c.estado === 'cerrado' ? <Badge tone="green">Cerrado</Badge> : c.estado === 'anulado' ? <Badge>Anulado</Badge> : null}<PrintButton label="Imprimir / PDF" /></>} />
      <DocumentoConteo c={c} empresa={locales.find((l) => l.id === c.local_id)} neg={c.local} editable={false} />
    </>
  )
}
