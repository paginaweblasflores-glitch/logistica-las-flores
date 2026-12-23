'use client'

import { useRef, useState } from 'react'
import { toast } from 'sonner'
import type { ActionResult } from '@/lib/actions'
import { AnularConMotivo } from '@/components/anular-con-motivo'
import { AvisoFilas, CABEZA, CELDA, enMayuscula, MarcoHoja, MesHoja, NUMERO_FILA, TablaHoja, useFiltrosHoja, type ColHoja, type FilaHoja, type FiltrosHoja, type Valores } from '@/components/hoja'
import { ReportExport } from '@/components/report-export'
import { APAGADO, ConfirmarDialogo } from '@/components/submit-button'
import { btnClass } from '@/components/ui'
import { fmtDate, fmtQty, fmtSoles, MESES } from '@/lib/format'
import { diasDelMes, red2, type Cuaderno, type DatosCuaderno, type FilaCuaderno } from '@/lib/produccion'
import { cn } from '@/lib/utils'
import { anularMovimiento, guardarCompra, precioDelMes } from './actions'

const COLOR = { papa: '#b0770a', carne: '#c8102e' }
const t = (v: number | string | null) => (v === null ? '' : String(v))
const num = (x?: string) => Number((x ?? '').replace(',', '.')) || 0
const sumar = (fs: FilaCuaderno[], k: 'sacos' | 'cantidad' | 'total') => red2(fs.reduce((s, f) => s + Number(f[k] ?? 0), 0))

/** El cuaderno de papa o el de carnes, con su cuenta del mes: producto × kilos × precio. */
export function HojaCuaderno({ cuaderno, datos: d, mes, hoy }: { cuaderno: Cuaderno; datos: DatosCuaderno; mes: string; hoy: string }) {
  const papa = cuaderno === 'papa', titulo = papa ? 'Compras de papa' : 'Compra de carnes'
  const [hoja, setHoja] = useState<'registro' | 'cuenta'>('registro')
  const [sel, setSel] = useState<string | null>(null)
  const [filtros, filtrar] = useFiltrosHoja(mes)
  const filas = d.filas.filter((f) => f.cuaderno === cuaderno), visibles = filas.filter((f) => !filtros.producto || filtros.producto.has(f.producto))
  const elegida = visibles.find((f) => f.id === sel)   // no se anula una fila que el filtro esconde
  const cuenta = resumen(d, cuaderno), total = red2(cuenta.reduce((s, x) => s + x.total, 0)), faltan = cuenta.filter((x) => x.sinPrecio).length
  const [y, m] = mes.split('-').map(Number)

  return (
    <MarcoHoja titulo={titulo} izquierda={<MesHoja mes={mes} hoy={hoy} ruta={`/produccion/${papa ? 'papa' : 'carnes'}`} />}
      acciones={<>
        {hoja !== 'cuenta' && (elegida && !elegida.kardex
          ? <AnularConMotivo action={anularMovimiento} campos={{ id: elegida.id }} className={btnClass('outline')} titulo="¿Anular esta fila?" detalle={`${fmtDate(elegida.dia)} · ${elegida.producto} · ${fmtQty(elegida.cantidad)} ${elegida.unidad}`}>Anular fila</AnularConMotivo>
          : <button type="button" disabled title="Elija una fila" className={cn(btnClass('outline'), APAGADO)}>Anular fila</button>)}
        <ReportExport archivo={`${titulo} ${MESES[m - 1]} ${y}`} etiqueta="Descargar Excel" hojas={() => Promise.resolve(enMayuscula([
          { nombre: papa ? 'PAPA' : 'CARNES', filas: filas.map((f) => ({ Fecha: fmtDate(f.dia), Producto: f.producto, ...(papa ? { Proveedor: f.proveedor, Sacos: f.sacos } : {}), Cantidad: f.cantidad, Unidad: f.unidad, Precio: f.precio, Total: f.total, Observación: f.observacion })) },
          { nombre: 'CUENTA DEL MES', filas: [...cuenta.map((x) => ({ Producto: x.producto, ...(papa ? { Sacos: x.sacos || null } : {}), Cantidad: x.cantidad, Unidad: x.unidad, Precio: x.precio, Total: x.total })), { Producto: 'TOTAL', ...(papa ? { Sacos: null } : {}), Cantidad: null, Unidad: '', Precio: null, Total: total }] },
        ]))} />
      </>}
      pestanas={[{ id: 'registro', nombre: papa ? 'PAPA' : 'CARNES', color: COLOR[cuaderno] }, { id: 'cuenta', nombre: 'CUENTA DEL MES', color: '#1c1917' }]}
      activa={hoja} onPestana={(id) => { setHoja(id as typeof hoja); setSel(null) }}
      estado={hoja === 'cuenta' ? <>{faltan > 0 && <span className="text-[#c00000]">Falta el precio de {faltan === 1 ? '1 producto' : `${faltan} productos`}</span>}<span className="ml-auto text-[15px]">Total del mes: <b>{fmtSoles(total)}</b></span></>
        : <><AvisoFilas filtros={filtros} onFiltros={filtrar} ven={visibles.length} de={filas.length} />{papa && <span className="ml-auto">Sacos: <b>{fmtQty(sumar(visibles, 'sacos'))}</b></span>}
            <span className={cn(!papa && 'ml-auto')}>Kilos: <b>{fmtQty(sumar(visibles.filter((f) => f.unidad === 'KG'), 'cantidad'))}</b></span>{papa && <span className="text-[15px]">Total: <b>{fmtSoles(sumar(visibles, 'total'))}</b></span>}</>}>
      {hoja === 'cuenta' ? <Cuenta papa={papa} filas={cuenta} total={total} mes={mes} /> : <Registro cuaderno={cuaderno} datos={d} filas={filas} mes={mes} hoy={hoy} sel={sel} setSel={setSel} filtros={filtros} onFiltros={filtrar} />}
    </MarcoHoja>
  )
}

function Registro({ cuaderno, datos: d, filas, mes, hoy, sel, setSel, filtros, onFiltros }: { cuaderno: Cuaderno; datos: DatosCuaderno; filas: FilaCuaderno[]; mes: string; hoy: string; sel: string | null; setSel: (id: string | null) => void; filtros: FiltrosHoja; onFiltros: (f: FiltrosHoja) => void }) {
  const papa = cuaderno === 'papa'
  const productos = d.productos.filter((p) => p.cuaderno === cuaderno && !p.kardex)
  const dialogo = useRef<HTMLDialogElement>(null)
  const [nuevo, setNuevo] = useState<{ nombre: string; seguir: (si: boolean) => void } | null>(null)
  const ultimoPrecio = (nombre: string) => productos.find((p) => p.nombre === nombre)?.precio
  const cols: ColHoja[] = [
    { k: 'dia', t: 'Fecha', ancho: 128, tipo: 'fecha' },
    { k: 'producto', t: 'Producto', ancho: papa ? 180 : 230, tipo: 'lista', filtro: papa ? undefined : 'valor', opciones: productos.map((p) => p.nombre), libre: true },
    ...(papa ? [{ k: 'proveedor', t: 'Proveedor', ancho: 160, tipo: 'lista' as const, opciones: d.proveedores ?? [], libre: true }, { k: 'sacos', t: 'Sacos', ancho: 72, tipo: 'numero' as const }] : []),
    { k: 'cantidad', t: papa ? 'Kilos' : 'Cantidad', ancho: papa ? 80 : 96, tipo: 'numero' },
    ...(papa ? [{ k: 'precio', t: 'Precio x kg', ancho: 100, tipo: 'numero' as const }, { k: 'total', t: 'Total', ancho: 100, tipo: 'calculo' as const }] : [{ k: 'unidad', t: 'Unidad', ancho: 80, tipo: 'calculo' as const }]),
    { k: 'observacion', t: 'Observación', ancho: papa ? 150 : 220, tipo: 'texto' },
  ]
  const lista: FilaHoja[] = filas.map((f) => ({
    id: f.id, fija: f.kardex ? 'El lomo se registra en el Kardex de carnes; aquí aparece solo.' : undefined,
    valores: { dia: f.dia, producto: f.producto, proveedor: t(f.proveedor ?? null), sacos: t(f.sacos), cantidad: t(f.cantidad), precio: t(f.precio), observacion: t(f.observacion) },
    ver: { unidad: <span className="block text-center">{f.unidad}</span>, total: f.total === null ? '' : <b>{fmtSoles(f.total)}</b>, ...(f.precio !== null ? { precio: fmtSoles(f.precio) } : {}), ...(f.kardex ? { observacion: <span className="text-muted">Del kardex de carnes</span> } : {}) },
  }))
  const dias = diasDelMes(mes), vacia: Valores = { dia: hoy < dias.at(-1)! ? hoy : dias.at(-1)! }
  const confirmarNuevo = (nombre: string) => new Promise<boolean>((seguir) => { setNuevo({ nombre, seguir }); setTimeout(() => dialogo.current?.showModal(), 0) })

  async function guardar(id: string | null, v: Valores): Promise<ActionResult> {
    if (v.producto && !d.productos.some((p) => p.nombre === v.producto) && !(await confirmarNuevo(v.producto))) return undefined
    return guardarCompra(id, { ...v, cuaderno })
  }
  return (
    <>
      <TablaHoja clave={`${mes}${cuaderno}`} cols={cols} filas={lista} hoy={hoy} color={{ fondo: COLOR[cuaderno], texto: '#fff' }} seleccion={sel} onSeleccion={setSel} vacia={vacia} conserva={['dia']} filtros={filtros} onFiltros={onFiltros}
        calcular={(v) => ({ total: num(v.cantidad) && num(v.precio) ? fmtSoles(red2(num(v.cantidad) * num(v.precio))) : ultimoPrecio(v.producto) && !v.precio ? <span className="text-[11.5px] font-normal text-muted normal-case">último: {fmtSoles(ultimoPrecio(v.producto))}</span> : '',
          unidad: <span className="block text-center">{v.producto ? productos.find((p) => p.nombre === v.producto)?.unidad ?? 'KG' : ''}</span> })}
        guardar={guardar} />
      <ConfirmarDialogo ref={dialogo} mensaje={`«${nuevo?.nombre ?? ''}» no está en la lista. ¿Agregarlo como producto nuevo?`} aceptarTexto="Sí, agregar"
        onAceptar={() => { nuevo?.seguir(true); dialogo.current?.close() }} onCerrar={() => nuevo?.seguir(false)} />
    </>
  )
}

type Linea = { id: string; producto: string; unidad: string; sacos: number; cantidad: number; precio: number | null; total: number; sinPrecio: boolean }
function resumen(d: DatosCuaderno, cuaderno: Cuaderno): Linea[] {
  return d.productos.filter((p) => p.cuaderno === cuaderno).flatMap((p) => {
    const fs = d.filas.filter((f) => f.producto_id === p.id)
    if (!fs.length) return []
    const conPrecio = fs.filter((f) => f.precio !== null), total = sumar(fs, 'total'), kilos = sumar(conPrecio, 'cantidad')
    return [{ id: p.id, producto: p.nombre, unidad: p.unidad, sacos: sumar(fs, 'sacos'), cantidad: sumar(fs, 'cantidad'), precio: kilos ? red2(total / kilos) : null, total, sinPrecio: conPrecio.length < fs.length }]
  })
}

/** Como la última hoja de su cuaderno. El precio de las carnes se escribe aquí una vez y vale para todo el mes. */
function Cuenta({ papa, filas, total, mes }: { papa: boolean; filas: Linea[]; total: number; mes: string }) {
  const cab = (x: string) => <th style={{ background: COLOR[papa ? 'papa' : 'carne'] }} className={cn(CABEZA, 'text-white')}>{x}</th>
  return (
    <table className="w-full max-w-4xl border-separate border-spacing-0 text-[13.5px] uppercase">
      <thead><tr><th className={cn(CABEZA, 'w-11 bg-[#e0e0e0] text-[#555]')}>N.º</th>{cab('Producto')}{papa && cab('Sacos')}{cab(papa ? 'Kilos' : 'Kilos / und.')}{cab('Precio')}{cab('Total')}</tr></thead>
      <tbody>
        {filas.map((f, i) => (
          <tr key={f.id}>
            <td className={NUMERO_FILA}>{i + 1}</td><td className={cn(CELDA, 'font-semibold')}>{f.producto}</td>
            {papa && <td className={cn(CELDA, 'text-right tabular')}>{f.sacos ? fmtQty(f.sacos) : ''}</td>}<td className={cn(CELDA, 'text-right tabular')}>{fmtQty(f.cantidad)} {f.unidad}</td>
            {papa ? <td className={cn(CELDA, 'text-right tabular')}>{f.precio === null ? '' : fmtSoles(f.precio)}</td> : <Precio key={`${mes}${f.precio}`} linea={f} mes={mes} />}
            <td className={cn(CELDA, 'text-right font-bold tabular')}>{f.total ? fmtSoles(f.total) : ''}</td>
          </tr>
        ))}
      </tbody>
      <tfoot><tr className="bg-ink-900 font-bold text-white"><td className="h-9" /><td colSpan={papa ? 4 : 3} className="px-2">Total del mes</td><td className="px-2 text-right text-[15px] tabular">{fmtSoles(total)}</td></tr></tfoot>
    </table>
  )
}

/** Celda del precio: se guarda al pasar a otra celda o con Enter; vacía, quita el precio. */
function Precio({ linea: l, mes }: { linea: Linea; mes: string }) {
  const [x, setX] = useState(t(l.precio)), [ocupado, setOcupado] = useState(false)
  async function guardar() {
    const quitar = !x.trim()
    if (ocupado || (quitar ? l.precio === null : num(x) === l.precio && !l.sinPrecio)) return
    setOcupado(true)
    try {
      const r = await precioDelMes(l.id, mes, x)
      if (r?.error) toast.error(r.error)
      else toast.success(quitar ? `Se quitó el precio de ${l.producto}.` : `Precio de ${l.producto} guardado.`)
    } catch { toast.error('No se pudo guardar el precio. Revise su conexión.') } finally { setOcupado(false) }
  }
  return (
    <td className={cn(CELDA, '!px-0 focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-[#1a7f43]', l.sinPrecio ? 'bg-[#fdeaea]' : 'bg-[#fffdf3]')}>
      <input type="text" inputMode="decimal" autoComplete="off" aria-label={`Precio de ${l.producto}`} placeholder="PRECIO" value={x} disabled={ocupado} onFocus={(e) => e.target.select()} onChange={(e) => setX(e.target.value.replace(/[^\d.,]/g, ''))}
        onBlur={guardar} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} className="h-8 w-full bg-transparent px-2 text-right tabular outline-none" />
    </td>
  )
}
