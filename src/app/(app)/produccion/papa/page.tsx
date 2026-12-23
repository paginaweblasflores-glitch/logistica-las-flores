import { PantallaCuaderno } from '../cuaderno'

export const metadata = { title: 'Compras de papa' }

export default function PapaPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  return <PantallaCuaderno cuaderno="papa" searchParams={searchParams} />
}
