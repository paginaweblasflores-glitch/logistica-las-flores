import { Smartphone } from 'lucide-react'
import { getUsuario } from '@/lib/session'
import { PageHeader, Section } from '@/components/ui'
import { InstalarApp } from '@/components/instalar-app'

export const metadata = { title: 'Mi cuenta' }

/** Configuración personal de cada usuario (todos los paneles): por ahora, instalar Logística como aplicación. */
export default async function CuentaPage() {
  const u = await getUsuario()
  return (
    <>
      <PageHeader title="Mi cuenta" description={`${u.nombre} · usuario ${u.username}`} />
      <Section icon={Smartphone} title="Instalar app" className="max-w-2xl">
        <p className="mb-4 text-sm text-muted">
          Instala Logística en el celular o en la computadora: queda un ícono en la pantalla de inicio y se abre como una aplicación,
          sin buscar la página en el navegador.
        </p>
        <InstalarApp />
      </Section>
    </>
  )
}
