import { ReceiptText } from 'lucide-react'
import { PantallaCompras } from '../lista-compras'

export const metadata = { title: 'Registrar precios' }

/** Compras: la fila lleva a poner lo que se pagó por cada producto. */
export default async function RegistrarPreciosPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  return <PantallaCompras titulo="Registrar precios" icono={ReceiptText} ruta="/pedidos/compras" precios params={await searchParams} />
}
