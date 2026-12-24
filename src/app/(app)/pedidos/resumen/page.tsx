import { CalendarDays, ChartColumn, Coins, ShoppingBasket, Store, TrendingUp } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { fmtDate, fmtInt, fmtSoles } from '@/lib/format'
import { resolverPeriodo } from '@/lib/periodo'
import { cantidadDe } from '@/lib/pedidos'
import { sp } from '@/lib/utils'
import { BarList, Bars } from '@/components/charts'
import { PeriodoSelector } from '@/components/periodo-selector'
import { EmptyState, PageHeader, Section, Stat } from '@/components/ui'

export const metadata = { title: 'Lo más pedido' }

type P = { nombre: string; veces: number; gasto: number; cantidades: { cantidad: number; unidad: string }[] }
type Resumen = { productos: P[]; areas: { nombre: string; veces: number; gasto: number }[]; dias: { fecha: string; gasto: number }[] }

/** Logística: qué productos piden más, en qué se gasta y qué área gasta más. */
export default async function ResumenPedidosPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams
  const periodo = resolverPeriodo({ periodo: sp(params, 'periodo') || undefined, desde: sp(params, 'desde'), hasta: sp(params, 'hasta') })
  const { data, error } = await (await createClient()).rpc('fn_pd_resumen', { p_desde: periodo.desde, p_hasta: periodo.hasta })
  if (error) throw error
  const { productos, areas, dias } = data as Resumen
  const total = dias.reduce((s, d) => s + d.gasto, 0)
  const porGasto = productos.filter((p) => p.gasto > 0).sort((a, b) => b.gasto - a.gasto).slice(0, 15)

  return (
    <>
      <PageHeader title="Lo más pedido" />
      <div className="mb-5"><PeriodoSelector actual={periodo.key} desde={periodo.desde} hasta={periodo.hasta} base="/pedidos/resumen" /></div>
      {!productos.length ? <Section title="Sin compras"><EmptyState title="Sin compras en estas fechas" /></Section> : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Gasto total" color="total" value={fmtSoles(total)} />
            <Stat label="Promedio por día" icon={Coins} value={fmtSoles(total / dias.length)} />
            <Stat label="Días de compra" icon={CalendarDays} value={fmtInt(dias.length)} />
            <Stat label="Productos distintos" value={fmtInt(productos.length)} />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <Section icon={ShoppingBasket} title="Productos más pedidos (veces)">
              <BarList format="num" items={productos.slice(0, 15).map((p) => ({ key: p.nombre, value: p.veces,
                label: <>{p.nombre} <span className="text-xs font-normal text-muted">{p.cantidades.map((c) => cantidadDe(c.cantidad, c.unidad)).join(' + ')}</span></> }))} />
            </Section>
            <Section icon={TrendingUp} title="En qué se gasta más">
              {porGasto.length ? <BarList items={porGasto.map((p) => ({ key: p.nombre, label: p.nombre, value: p.gasto, share: p.gasto / total }))} /> : <EmptyState title="Todavía sin precios" />}
            </Section>
            <Section icon={Store} title="Gasto por área">
              <BarList items={areas.map((a) => ({ key: a.nombre, label: a.nombre, value: a.gasto, share: total ? a.gasto / total : undefined }))} />
              <p className="mt-4 text-xs text-muted">Repartido según lo que pidió cada área.</p>
            </Section>
            <Section icon={ChartColumn} title="Gasto por día">
              <Bars data={dias.map((d) => ({ dia: fmtDate(d.fecha).slice(0, 5), gasto: d.gasto }))} x="dia" series={[{ key: 'gasto', name: 'Gasto' }]} />
            </Section>
          </div>
        </>
      )}
    </>
  )
}
