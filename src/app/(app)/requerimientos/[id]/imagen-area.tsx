'use client'

import { useState } from 'react'
import { ImageDown, MessageCircle } from 'lucide-react'
import { btnClass } from '@/components/ui'
import { useSeleccion } from './seleccion'
import { FUENTE, TINTA, GRIS, LINEA, FONDO, MARCA, partir, cargarImagen, useCelular, entregarImagen } from './enviar-whatsapp'

/** un bien para comprar: lo que necesita saber quien compra */
export type BienCompra = { id: string; descripcion: string; cantidad: string; imagen: string | null; marca: string | null; detalle: string | null; area: string | null }

type Datos = { numero: string; area: string; empresa: string; ruc: string; logo: string; bienes: BienCompra[] }

const W = 1080, P = 48
const FOTO_W = 380, FOTO_H = 330

/**
 * La imagen del requerimiento de un área para quien va a comprar: cada bien con su FOTO GRANDE, la cantidad
 * (aprobada), la marca, la observación y el área. Sin precios ni firmas.
 */
async function dibujar(d: Datos): Promise<Blob> {
  const medir = document.createElement('canvas').getContext('2d')!
  const xTexto = P + FOTO_W + 32, anchoTexto = W - P - xTexto
  // alto de cada bien: la foto o el texto, lo que sea más alto
  const bloques = d.bienes.map((b) => {
    medir.font = `bold 30px ${FUENTE}`
    const nombre = partir(medir, b.descripcion, anchoTexto)
    medir.font = `24px ${FUENTE}`
    // para quien compra: solo la marca; el motivo es interno y el área ya va arriba (salvo que sea otra)
    const otraArea = b.area && b.area.trim().toUpperCase() !== d.area.trim().toUpperCase() ? `Área: ${b.area}` : null
    const extra = [b.marca && `Marca: ${b.marca}`, otraArea].filter(Boolean) as string[]
    const lineas = extra.flatMap((t) => partir(medir, t, anchoTexto))
    const altoTexto = nombre.length * 38 + 64 + lineas.length * 32
    return { b, nombre, lineas, alto: Math.max(b.imagen ? FOTO_H : 0, altoTexto) + 40 }
  })
  const arriba = 190
  const alto = arriba + bloques.reduce((s, x) => s + x.alto, 0) + 70
  const fotos = await Promise.all(d.bienes.map((b) => (b.imagen ? cargarImagen(b.imagen) : Promise.resolve(null))))

  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = alto
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, alto)
  ctx.fillStyle = MARCA; ctx.fillRect(0, 0, W, 10)
  ctx.textBaseline = 'alphabetic'

  // encabezado: logo y empresa · qué requerimiento y de qué área
  const logo = await cargarImagen(d.logo)
  let x = P
  if (logo) { const w = Math.min(200, (logo.width / logo.height) * 90); ctx.drawImage(logo, P, 40, w, 90); x = P + w + 24 }
  // la razón social sin pisar «PARA COMPRAR» (si no entra, en dos líneas)
  ctx.fillStyle = TINTA; ctx.font = `bold 24px ${FUENTE}`
  const razon = partir(ctx, d.empresa, W - P - 300 - x).slice(0, 2)
  razon.forEach((l, j) => ctx.fillText(l, x, 66 + j * 28))
  ctx.fillStyle = GRIS; ctx.font = `20px ${FUENTE}`; ctx.fillText(`RUC ${d.ruc} · Área: ${d.area}`, x, 66 + razon.length * 28 + 8)
  ctx.textAlign = 'right'
  ctx.fillStyle = TINTA; ctx.font = `bold 36px ${FUENTE}`; ctx.fillText('PARA COMPRAR', W - P, 96)
  ctx.textAlign = 'left'
  ctx.fillStyle = TINTA; ctx.fillRect(P, 150, W - 2 * P, 3)

  let y = arriba
  bloques.forEach((x, i) => {
    const foto = fotos[i]
    // la foto, lo más grande posible dentro de su recuadro (sin deformarla)
    if (foto) {
      ctx.fillStyle = FONDO; ctx.fillRect(P, y, FOTO_W, FOTO_H)
      const e = Math.min(FOTO_W / foto.width, FOTO_H / foto.height)
      const fw = foto.width * e, fh = foto.height * e
      ctx.drawImage(foto, P + (FOTO_W - fw) / 2, y + (FOTO_H - fh) / 2, fw, fh)
      ctx.strokeStyle = LINEA; ctx.lineWidth = 2; ctx.strokeRect(P, y, FOTO_W, FOTO_H)
    }
    const tx = foto ? xTexto : P
    let ty = y + 34
    ctx.fillStyle = GRIS; ctx.font = `bold 22px ${FUENTE}`; ctx.fillText(`${i + 1}.`, tx, ty)
    ctx.fillStyle = TINTA; ctx.font = `bold 30px ${FUENTE}`
    x.nombre.forEach((l, j) => ctx.fillText(l, tx + 40, ty + j * 38))
    ty += x.nombre.length * 38 + 16
    ctx.fillStyle = MARCA; ctx.font = `bold 34px ${FUENTE}`; ctx.fillText(x.b.cantidad, tx + 40, ty + 10)
    ty += 48
    ctx.fillStyle = TINTA; ctx.font = `24px ${FUENTE}`
    x.lineas.forEach((l, j) => ctx.fillText(l, tx + 40, ty + j * 32))
    y += x.alto
    ctx.fillStyle = LINEA; ctx.fillRect(P, y - 20, W - 2 * P, 2)
  })
  ctx.fillStyle = GRIS; ctx.font = `20px ${FUENTE}`
  ctx.fillText(`${d.bienes.length} ${d.bienes.length === 1 ? 'bien' : 'bienes'} para comprar`, P, alto - 34)

  return new Promise((ok, mal) => canvas.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo crear la imagen'))), 'image/jpeg', 0.9))
}

/** «Descargar imagen» (computadora) o «Enviar por WhatsApp» (celular) del requerimiento de un área. */
export function ImagenArea(d: Datos) {
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const celular = useCelular()
  // solo los bienes marcados en la tabla (los de este proveedor)
  const s = useSeleccion()
  const bienes = s ? d.bienes.filter((b) => s.marcados.has(b.id)) : d.bienes

  async function generar() {
    const ids = bienes.map((b) => b.id)
    if (s?.confirmar && !s.confirmar(ids)) return   // alguno ya se envió: se pregunta antes
    setOcupado(true); setAviso(null)
    try {
      const r = await entregarImagen(await dibujar({ ...d, bienes }), `Comprar_${d.numero}.jpg`, `Para comprar · Requerimiento ${d.numero}`, celular)
      if (r.aviso) setAviso(r.aviso)
      // listo: quedan en verde como enviados y las casillas vacías para el siguiente proveedor
      if (r.hecho) { if (s?.alListo) s.alListo(ids); else s?.poner([], false) }
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo crear la imagen.')
    } finally { setOcupado(false) }
  }

  return (
    <span className="relative inline-flex">
      <button type="button" onClick={generar} disabled={ocupado || !bienes.length} className={btnClass('outline')}
        title={bienes.length ? 'La foto de cada bien marcado, la cantidad y sus detalles: para enviar a quien va a comprar' : 'Marque en la tabla los productos que va a pedir'}>
        {celular ? <MessageCircle className="size-4" /> : <ImageDown className="size-4" />}
        {ocupado ? 'Preparando…' : celular ? 'Enviar por WhatsApp' : 'Descargar imagen'}
      </button>
      {aviso && <span role="status" className="absolute top-full right-0 z-10 mt-2 w-72 rounded-lg border border-line bg-white px-3 py-2 text-xs text-ink-700 shadow-lg">{aviso}</span>}
    </span>
  )
}
