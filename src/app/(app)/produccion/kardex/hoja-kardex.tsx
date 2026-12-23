'use client'

import { useMemo, useState } from 'react'
import { AnularConMotivo } from '@/components/anular-con-motivo'
import { enMayuscula, MarcoHoja, MesHoja, NUMERO_FILA, CABEZA, CELDA, TablaHoja, pasaFiltros, type ColHoja, type FilaHoja, type FiltrosHoja, type Valores } from '@/components/hoja'
import { ReportExport, type Hoja } from '@/components/report-export'
import { APAGADO } from '@/components/submit-button'
import { btnClass } from '@/components/ui'
import { fmtDate, fmtQty, MESES } from '@/lib/format'
import { diasDelMes, red2, type CarneKardex, type DatosKardex, type FilaKardex } from '@/lib/produccion'
import { cn } from '@/lib/utils'
import { anularMovimiento, guardarMovimiento } from '../actions'

const COLORES = ['#c8102e', '#b0770a', '#7a5bb5', '#a14a76', '#3a6ea5', '#0f8a8a', '#4c8c12', '#c2570c', '#6b5b3e', '#44546a']
const TOTAL = 'totalizado'
const SIN_FILTROS: FiltrosHoja = {}
const INGRESA = 'INGRESA', CONTEO = 'CONTEO'
const t = (v: number | string | null) => (v === null ? '' : String(v))
const saldoVisto = (n: number) => <b className={cn(n < 0 && 'text-[#c00000]')}>{fmtQty(n)}</b>
const cuadre = (dif: number) => (Math.abs(dif) < 0.05 ? { texto: 'CUADRA', bien: true } : { texto: `${dif < 0 ? 'FALTA' : 'SOBRA'} ${fmtQty(Math.abs(red2(dif)))}`, bien: false })

/** Una hoja por carne, como su Excel. El saldo se calcula solo; la venta llega de «Venta del día». */
export function HojaKardex({ datos: d, mes, hoy }: { datos: DatosKardex; mes: string; hoy: string }) {
  const [hoja, setHoja] = useState(d.carnes[0]?.id ?? TOTAL)
  const [sel, setSel] = useState<string | null>(null)
  const nombreDe = useMemo(() => new Map([['ingresa', INGRESA], ['conteo', CONTEO], ...d.conceptos.map((c) => [c.codigo, c.nombre] as const)]), [d.conceptos])
  const carne = d.carnes.find((c) => c.id === hoja)
  const filas = useMemo(() => d.filas.filter((f) => f.producto_id === hoja), [d.filas, hoja])
  // los filtros de cada carne en cada mes, como las hojas de su Excel
  const [filtrosDe, setFiltrosDe] = useState<Record<string, FiltrosHoja>>({})
  const filtros = filtrosDe[mes + hoja] ?? SIN_FILTROS, hayFiltros = Object.keys(filtros).length > 0
  const filtrar = (f: FiltrosHoja) => setFiltrosDe((x) => ({ ...x, [mes + hoja]: f }))
  const cols = useMemo(() => (carne ? columnas(carne, d) : []), [carne, d])
  const lista = useMemo(() => filasDeHoja(filas, nombreDe), [filas, nombreDe])
  const visibles = filas.filter((_, i) => pasaFiltros(cols, lista[i], filtros))
  const elegida = visibles.find((f) => f.id === sel)   // no se anula una fila que el filtro esconde
  const [y, m] = mes.split('-').map(Number)
  const ultima = filas.at(-1)

  return (
    <MarcoHoja titulo="Kardex de carnes" izquierda={<MesHoja mes={mes} hoy={hoy} ruta="/produccion/kardex" />}
      acciones={<>
        {carne && (elegida && !elegida.auto
          ? <AnularConMotivo action={anularMovimiento} campos={{ id: elegida.id }} className={btnClass('outline')} titulo={`¿Anular esta fila de ${carne.nombre}?`}
              detalle={`${fmtDate(elegida.dia)} · ${nombreDe.get(elegida.concepto)} · ${fmtQty(elegida.cantidad ?? elegida.conteo)}. El saldo se vuelve a calcular.`}>Anular fila</AnularConMotivo>
          : <button type="button" disabled title="Elija una fila" className={cn(btnClass('outline'), APAGADO)}>Anular fila</button>)}
        <ReportExport archivo={`Kardex de carnes ${MESES[m - 1]} ${y}`} etiqueta="Descargar Excel" hojas={() => Promise.resolve(enMayuscula(libro(d, nombreDe)))} />
      </>}
      pestanas={[...d.carnes.map((c, i) => ({ id: c.id, nombre: c.nombre, color: COLORES[i % COLORES.length] })), { id: TOTAL, nombre: 'TOTALIZADO', color: '#1c1917' }]}
      activa={hoja} onPestana={(id) => { setHoja(id); setSel(null) }}
      estado={carne ? <>
        {hayFiltros ? <span className="flex items-center gap-3">Se ven {visibles.length} de {filas.length} filas <button type="button" onClick={() => filtrar({})} className={btnClass('outline', 'sm')}>Quitar filtros</button></span>
          : <span>Para corregir una fila: doble clic</span>}
        <span className="ml-auto">Ingresó: <b>{fmtQty(suma(visibles, 'ingreso'))}</b></span><span>Salió: <b>{fmtQty(suma(visibles, 'salida'))}</b></span>
        <span className="text-[15px]">Saldo: {saldoVisto(ultima?.saldo ?? carne.inicial)} {carne.porcion}</span>
      </> : undefined}>
      {carne ? <HojaCarne carne={carne} cols={cols} lista={lista} filas={filas} filtros={filtros} onFiltros={filtrar} mes={mes} hoy={hoy} nombreDe={nombreDe} color={COLORES[d.carnes.indexOf(carne) % COLORES.length]} sel={sel} setSel={setSel} />
        : <Totalizado datos={d} />}
    </MarcoHoja>
  )
}

const suma = (fs: FilaKardex[], tipo: string) => red2(fs.reduce((s, f) => (f.tipo === tipo ? s + Number(f.cantidad) : s), 0))

const entra = (v: Valores) => v.concepto === INGRESA, cuenta = (v: Valores) => v.concepto === CONTEO
function columnas(carne: CarneKardex, d: DatosKardex): ColHoja[] {
  const porUnidad = carne.unidad === 'UND'
  return [
    { k: 'dia', t: 'Fecha', ancho: 120, tipo: 'fecha' },
    { k: 'concepto', t: 'Concepto', ancho: 124, tipo: 'lista', opciones: [INGRESA, ...d.conceptos.map((c) => c.nombre), CONTEO] },
    ...(porUnidad ? [{ k: 'proveedor', t: 'Proveedor', ancho: 150, tipo: 'lista' as const, opciones: d.proveedores, libre: true, activa: entra }, { k: 'guia', t: 'Guía', ancho: 64, tipo: 'texto' as const, activa: entra }]
      : [{ k: 'kilos', t: 'Peso (kg)', ancho: 90, tipo: 'numero' as const, activa: entra }]),
    ...(carne.hueso_grasa ? [{ k: 'hueso', t: 'Hueso', ancho: 70, tipo: 'numero' as const, activa: entra }, { k: 'grasa', t: 'Grasa', ancho: 70, tipo: 'numero' as const, activa: entra }] : []),
    ...(carne.merma ? [{ k: 'merma', t: 'Merma', ancho: 74, tipo: 'numero' as const, activa: entra }] : []),
    { k: 'ingreso', t: 'Ingreso', ancho: 82, tipo: 'numero', activa: entra },
    { k: 'egreso', t: 'Egreso', ancho: 80, tipo: 'numero', activa: (v) => !!v.concepto && !entra(v) && !cuenta(v) },
    { k: 'saldo', t: 'Saldo', ancho: 78, tipo: 'calculo' },
    { k: 'conteo', t: 'Conteo', ancho: 80, tipo: 'numero', activa: cuenta },
    { k: 'observacion', t: 'Observación', ancho: 150, tipo: 'texto' },
  ]
}
function filasDeHoja(filas: FilaKardex[], nombreDe: Map<string, string>): FilaHoja[] {
  return filas.map((f) => {
    const c = f.tipo === 'conteo' ? cuadre(Number(f.conteo) - f.saldo) : null
    return {
      id: f.id, color: c ? (c.bien ? '#eef6e8' : '#fdeaea') : f.tipo === 'ingreso' ? '#f3f8fd' : undefined,
      fija: f.auto ? 'Esta venta viene de la hojita: corríjala en «Venta del día».' : undefined,
      valores: { dia: f.dia, concepto: nombreDe.get(f.concepto) ?? '', proveedor: t(f.proveedor), guia: t(f.guia), kilos: t(f.kilos), hueso: t(f.hueso), grasa: t(f.grasa), merma: t(f.merma),
        ingreso: f.tipo === 'ingreso' ? t(f.cantidad) : '', egreso: f.tipo === 'salida' ? t(f.cantidad) : '', saldo: t(f.saldo), conteo: t(f.conteo), observacion: t(f.observacion) },
      leido: f.auto ? { observacion: 'HOJITA DEL DÍA' } : c ? { observacion: c.texto } : undefined,
      ver: { saldo: saldoVisto(f.saldo), ...(f.auto ? { observacion: <span className="text-muted">Hojita del día</span> } : {}),
        ...(c ? { observacion: <><b className={c.bien ? 'text-leaf-600' : 'text-[#c00000]'}>{c.texto}</b>{f.observacion && ` · ${f.observacion}`}</> } : {}) },
    }
  })
}

function HojaCarne({ carne, cols, lista, filas, mes, hoy, nombreDe, color, sel, setSel, filtros, onFiltros }: {
  carne: CarneKardex; cols: ColHoja[]; lista: FilaHoja[]; filas: FilaKardex[]; mes: string; hoy: string; nombreDe: Map<string, string>; color: string; sel: string | null; setSel: (id: string | null) => void
  filtros: FiltrosHoja; onFiltros: (f: FiltrosHoja) => void
}) {
  const codigoDe = (nombre: string) => [...nombreDe].find(([, n]) => n === nombre)?.[0] ?? ''
  // saldo al cerrar un día, sin la fila que se está corrigiendo
  const saldoAl = (dia: string, sin: string | null) => red2(carne.inicial + filas.reduce((s, f) => (f.dia <= dia && f.id !== sin ? s + (f.tipo === 'ingreso' ? Number(f.cantidad) : f.tipo === 'salida' ? -Number(f.cantidad) : 0) : s), 0))
  const num = (x?: string) => Number((x ?? '').replace(',', '.')) || 0
  const dias = diasDelMes(mes), vacia: Valores = { dia: hoy < dias.at(-1)! ? hoy : dias.at(-1)! }

  return (
    <TablaHoja clave={`${mes}${carne.id}`} cols={cols} filas={lista} hoy={hoy} color={{ fondo: color, texto: '#fff' }} seleccion={sel} onSeleccion={setSel} filtros={filtros} onFiltros={onFiltros}
      vacia={vacia} conserva={['dia']}
      inicio={{ concepto: 'SALDO ANTERIOR', saldo: saldoVisto(carne.inicial) }}
      calcular={(v, id) => {
        if (!v.dia?.startsWith(mes)) return {}
        const mueve = entra(v) ? num(v.ingreso) : cuenta(v) ? 0 : -num(v.egreso), antes = filas.find((f) => f.id === id)
        // al corregir sin cambiar el día, el saldo de esa misma fila
        if (antes?.dia === v.dia) return { saldo: saldoVisto(red2(antes.saldo - (antes.tipo === 'ingreso' ? Number(antes.cantidad) : antes.tipo === 'salida' ? -Number(antes.cantidad) : 0) + mueve)) }
        return { saldo: saldoVisto(red2(saldoAl(v.dia, id) + mueve)) }
      }}
      guardar={(id, v) => guardarMovimiento(id, { ...v, producto: carne.id, concepto: codigoDe(v.concepto) })} />
  )
}

/** Los totales por concepto de todas las carnes, sin llenar nada. */
function resumen(d: DatosKardex) {
  const usados = d.conceptos.filter((c) => ['venta', 'puca', 'perdida'].includes(c.codigo) || d.filas.some((f) => f.concepto === c.codigo))
  const filas = d.carnes.map((c) => {
    const suyas = d.filas.filter((f) => f.producto_id === c.id), ultimo = suyas.filter((f) => f.tipo === 'conteo').at(-1)
    return { c, ingreso: suma(suyas, 'ingreso'), salidas: usados.map((u) => suma(suyas.filter((f) => f.concepto === u.codigo), 'salida')), saldo: suyas.at(-1)?.saldo ?? c.inicial, ultimo }
  })
  return { usados, filas }
}

function Totalizado({ datos }: { datos: DatosKardex }) {
  const { usados, filas } = resumen(datos)
  const cab = (x: string) => <th key={x} className={cn(CABEZA, 'bg-ink-900 text-white')}>{x}</th>
  return (
    <table className="w-full border-separate border-spacing-0 text-[13px] uppercase">
      <thead><tr><th className={cn(CABEZA, 'bg-[#e0e0e0] text-[#555]')}>N.º</th>{cab('Carne')}{cab('Anterior')}{cab('Ingresa')}{usados.map((u) => cab(u.nombre))}{cab('Saldo')}{cab('Último conteo')}</tr></thead>
      <tbody>
        {filas.map((f, i) => {
          const c = f.ultimo && cuadre(Number(f.ultimo.conteo) - f.ultimo.saldo)
          return (
            <tr key={f.c.id} className="hover:bg-[#f6f9ff]">
              <td className={NUMERO_FILA}>{i + 1}</td><td className={cn(CELDA, 'font-bold')}>{f.c.nombre}</td>
              <td className={cn(CELDA, 'text-right tabular')}>{fmtQty(f.c.inicial)}</td><td className={cn(CELDA, 'text-right tabular')}>{fmtQty(f.ingreso)}</td>
              {f.salidas.map((s, j) => <td key={j} className={cn(CELDA, 'text-right tabular')}>{s ? fmtQty(s) : ''}</td>)}
              <td className={cn(CELDA, 'bg-[#fbf7ea] text-right text-sm tabular')}>{saldoVisto(f.saldo)}</td>
              <td className={cn(CELDA, 'whitespace-nowrap')}>{c && <>{fmtDate(f.ultimo!.dia).slice(0, 5)}: {fmtQty(f.ultimo!.conteo)} · <b className={c.bien ? 'text-leaf-600' : 'text-[#c00000]'}>{c.texto}</b></>}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function libro(d: DatosKardex, nombreDe: Map<string, string>): Hoja[] {
  const { usados, filas } = resumen(d)
  return [
    ...d.carnes.map((c) => ({
      nombre: c.nombre, filas: [
        { Fecha: '', Concepto: 'SALDO ANTERIOR', ...(c.unidad === 'UND' ? { Proveedor: '', Guía: '' } : { 'Peso (kg)': null }), Ingreso: null, Egreso: null, Saldo: c.inicial, ...(c.hueso_grasa ? { Hueso: null, Grasa: null } : {}), ...(c.merma ? { Merma: null } : {}), Conteo: null, Observación: '' },
        ...d.filas.filter((f) => f.producto_id === c.id).map((f) => ({
          Fecha: fmtDate(f.dia), Concepto: nombreDe.get(f.concepto) ?? '', ...(c.unidad === 'UND' ? { Proveedor: f.proveedor, Guía: f.guia } : { 'Peso (kg)': f.kilos }),
          Ingreso: f.tipo === 'ingreso' ? f.cantidad : null, Egreso: f.tipo === 'salida' ? f.cantidad : null, Saldo: f.saldo, ...(c.hueso_grasa ? { Hueso: f.hueso, Grasa: f.grasa } : {}), ...(c.merma ? { Merma: f.merma } : {}), Conteo: f.conteo,
          Observación: f.auto ? 'HOJITA DEL DÍA' : f.tipo === 'conteo' ? [cuadre(Number(f.conteo) - f.saldo).texto, f.observacion].filter(Boolean).join(' · ') : f.observacion ?? '',
        })),
      ],
    })),
    { nombre: 'TOTALIZADO', filas: filas.map((f) => ({ Carne: f.c.nombre, 'Saldo anterior': f.c.inicial, Ingresa: f.ingreso, ...Object.fromEntries(usados.map((u, i) => [u.nombre, f.salidas[i]])), Saldo: f.saldo })) },
  ]
}
