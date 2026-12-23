import { PantallaCuaderno } from '../cuaderno'

export const metadata = { title: 'Compra de carnes' }

export default function CarnesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  return <PantallaCuaderno cuaderno="carne" searchParams={searchParams} />
}
