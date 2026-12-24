import Link from 'next/link'
import { Beef, CalendarDays, CalendarRange, ChevronRight, CircleAlert, ClipboardCheck, ClipboardList, Hourglass, Layers, NotebookPen, Percent, Soup, PackageSearch, PackageX, ShoppingBasket, Store, TimerOff, TrendingDown, TrendingUp, Users, Warehouse, type LucideIcon } from 'lucide-react'
import { Section, Stat } from '@/components/ui'
import { BarList, Bars } from '@/components/charts'
import { PALETTE } from '@/lib/palette'
import { cn } from '@/lib/utils'
import type { Bloque, Reporte } from '@/lib/reporte'
import { TablaReporte } from './tabla'

const ICONO: Record<string, LucideIcon> = { almacenes: Warehouse, serie: CalendarRange, categorias: Layers, areas: Users, proveedores: Store, productos: ShoppingBasket, precios: TrendingUp, consumidos: PackageSearch,
  perdidas: TrendingDown, acabarse: Hourglass, quietos: PackageX, vencer: TimerOff, requerimientos: ClipboardList, tipos: ClipboardCheck, corregir: CircleAlert,
  kardex: Beef, ventas: TrendingUp, platos: Soup, motivos: TrendingDown, salidas: ClipboardList, conteos: ClipboardCheck, cuyes: Store, rendimiento: Percent, papa: NotebookPen, carnes: NotebookPen, meses: CalendarRange, dias: CalendarDays }

function BloqueReporte({ b }: { b: Bloque }) {
  return (
    <Section icon={ICONO[b.id]} title={b.titulo} className={cn(!b.medio && 'xl:col-span-2')} bodyClassName="p-0"
      actions={b.ver && <Link href={b.ver.href} className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand-700 hover:underline">{b.ver.label} <ChevronRight className="size-3.5" /></Link>}>
      {b.nota && <p className="px-5 pt-3 pb-2 text-xs text-muted">{b.nota}</p>}
      {!b.filas.length ? <p className="px-5 py-8 text-center text-sm text-muted">Sin datos en este periodo</p>
        : b.serie ? <>
            <div className="p-5"><Bars data={b.serie.puntos.map((p) => ({ x: p.x, a: p.v[0], b: p.v[1] }))} x="x" format={b.serie.f === 'soles' ? 'soles' : 'num'} height={260}
              series={b.serie.nombres.map((name, i) => ({ key: i ? 'b' : 'a', name, color: i ? PALETTE.amber : PALETTE.red }))} /></div>
            {b.serie.conTabla && <TablaReporte cols={b.cols} filas={b.filas} />}
          </>
        : <>
            {b.barras && <div className="p-5"><BarList items={b.barras.map((x) => ({ key: x.nombre, label: x.nombre, value: x.valor, share: x.parte }))} /></div>}
            {!b.soloBarras && <TablaReporte cols={b.cols} filas={b.filas} />}
          </>}
    </Section>
  )
}

/** El reporte en pantalla: resumen en frases, cifras y un bloque por pregunta. */
export function VistaReporte({ reporte: r }: { reporte: Reporte }) {
  return (
    <>
      <p className="mb-4 text-sm text-muted">Periodo: <b className="text-ink-900">{r.rango.detalle}</b> · comparado con {r.rango.comparado}</p>
      <Section title="Resumen" className="mb-5">
        <ul className="space-y-2.5 text-sm">{r.resumen.map((f) => <li key={f} className="flex gap-2.5"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-600" />{f}</li>)}</ul>
      </Section>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{r.tarjetas.map((t) => <Stat key={t.titulo} label={t.titulo} value={t.valor} hint={t.nota} color={t.color} tone={t.tone} />)}</div>
      <div className="mb-5 grid grid-cols-1 items-start gap-5 xl:grid-cols-2">{r.bloques.map((b) => <BloqueReporte key={b.id} b={b} />)}</div>
    </>
  )
}
