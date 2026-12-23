import jsPDF from 'jspdf'
import { fmtDate, fmtInt, fmtPct, fmtQty, fmtSoles } from '@/lib/format'
import { LOGO_DOC } from '@/lib/empresa'
import { PALETTE } from '@/lib/palette'
import { aLaDerecha, filaTotal, fmtValor, colsDetalle, TITULO_DETALLE, type Bloque, type Columna, type Detalle, type Fila, type Reporte, type TipoDetalle } from '@/lib/reporte'

/**
 * El reporte en PDF: documento de verdad (texto, tablas y gráficos dibujados), con las mismas cifras de la pantalla.
 * Las tablas largas muestran las primeras filas y juntan el resto en una sola fila, así el total siempre cuadra.
 */
const M = 14, PIE = 12, MAX_FILAS = 15
const TINTA = '#1F2228', GRIS = '#6B7280', LINEA = '#E3E1DC', FONDO = '#F1EEE8'

async function logoPNG(url: string) {
  const img = new Image()
  await new Promise<void>((ok, mal) => { img.onload = () => ok(); img.onerror = () => mal(new Error('logo')); img.src = url })
  const c = document.createElement('canvas')
  const escala = Math.min(1, 600 / img.naturalWidth)
  c.width = Math.round(img.naturalWidth * escala); c.height = Math.round(img.naturalHeight * escala)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return { datos: c.toDataURL('image/png'), proporcion: c.width / c.height }
}

export async function reportePDF(r: Reporte, op: { usuario: string; detalle?: Partial<Record<TipoDetalle, Detalle>> }) {
  const logo = await logoPNG(LOGO_DOC[r.codigo] ?? LOGO_DOC.LF).catch(() => null)
  const color = r.codigo === 'UM' ? PALETTE.blue : PALETTE.red
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const ancho = doc.internal.pageSize.getWidth(), alto = doc.internal.pageSize.getHeight()
  const util = ancho - M * 2, fin = alto - PIE - 5
  let y = 0
  const letra = (tam: number, negrita = false, tono = TINTA) => { doc.setFont('helvetica', negrita ? 'bold' : 'normal'); doc.setFontSize(tam); doc.setTextColor(tono) }
  // los espacios especiales de los montos («S/ 5») no miden bien en la letra del PDF
  const limpio = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ')
  const cortar = (t: string, max: number) => {
    let s = limpio(t)
    if (doc.getTextWidth(s) <= max) return s
    while (s.length > 1 && doc.getTextWidth(`${s}…`) > max) s = s.slice(0, -1)
    return `${s.trimEnd()}…`
  }

  function pagina() {
    doc.addPage()
    letra(8.5, true, color); doc.text(r.titulo, M, M)
    letra(8.5, false, GRIS); doc.text(limpio(`${r.negocio} · ${r.rango.titulo}`), ancho - M, M, { align: 'right' })
    doc.setDrawColor(LINEA); doc.setLineWidth(0.3); doc.line(M, M + 3, ancho - M, M + 3)
    y = M + 10
  }
  const caben = (h: number) => { if (y + h > fin) pagina() }

  function titulo(t: string, nota?: string, reserva = 24) {
    letra(8.5)
    const lineas: string[] = nota ? doc.splitTextToSize(limpio(nota), util - 4) : []
    caben(10 + lineas.length * 3.8 + reserva)
    y += 3
    doc.setFillColor(color); doc.rect(M, y - 4, 1.3, 5.4, 'F')
    letra(12, true); doc.text(limpio(t), M + 4, y)
    y += 4.8
    if (lineas.length) { letra(8.5, false, GRIS); doc.text(lineas, M + 4, y); y += lineas.length * 3.8 }
    y += 1.6
  }

  function tabla(cols: Columna[], filas: Fila[], total: Fila | null, tam = 7.8, resto: Fila | null = null) {
    const suma = cols.reduce((s, c) => s + (c.w ?? 1), 0)
    const xs = cols.map((c) => ({ ...c, a: ((c.w ?? 1) / suma) * util, der: aLaDerecha(c) }))
    const alto1 = tam * 0.42
    const cabecera = () => {
      doc.setFillColor(TINTA); doc.rect(M, y, util, 6, 'F')
      letra(7.2, true, '#FFFFFF')
      let x = M
      for (const c of xs) { doc.text(cortar(c.t, c.a - 2.4), c.der ? x + c.a - 1.2 : x + 1.2, y + 4.1, { align: c.der ? 'right' : 'left' }); x += c.a }
      y += 6
    }
    const fila = (f: Fila, i: number, negrita = false, juntas = 0) => {
      letra(tam, negrita)
      // hasta 2 líneas por celda; una fila nunca se parte entre dos páginas
      const celdas = xs.map((c) => {
        const t = f[c.k] === '' ? '' : limpio(fmtValor(f[c.k], c.f))
        if (c.der) return [cortar(t, c.a - 2.4)]
        const p: string[] = doc.splitTextToSize(t, c.a - 2.4)
        return p.length <= 2 ? p : [p[0], cortar(p.slice(1).join(' '), c.a - 2.4)]
      })
      const h = Math.max(...celdas.map((c) => c.length)) * alto1 + 2.6
      if (y + h + juntas > fin) { pagina(); cabecera(); letra(tam, negrita) }
      if (negrita || i % 2) { doc.setFillColor(negrita ? FONDO : '#FAF9F6'); doc.rect(M, y, util, h, 'F') }
      let x = M
      xs.forEach((c, j) => { doc.text(celdas[j], c.der ? x + c.a - 1.2 : x + 1.2, y + 1.2 + alto1 * 0.85, { align: c.der ? 'right' : 'left' }); x += c.a })
      doc.setDrawColor(LINEA); doc.setLineWidth(0.15); doc.line(M, y + h, M + util, y + h)
      y += h
    }
    caben(6 + 4 * 6)
    cabecera()
    // la última fila, «Otros» y el total van juntos: ninguno queda solo en la página siguiente
    const cola = (resto ? 6 : 0) + (total ? 6 : 0)
    filas.forEach((f, i) => fila(f, i, false, i === filas.length - 1 ? cola : 0))
    if (resto) fila(resto, filas.length)
    if (total) fila(total, 0, true)
    y += 5
  }

  function barras(xs: NonNullable<Bloque['barras']>) {
    const max = Math.max(...xs.map((b) => b.valor), 0) || 1, wNombre = 58, wValor = 40, w = util - wNombre - wValor
    xs.forEach((b) => {
      caben(6.6)
      letra(8.6); doc.text(cortar(b.nombre, wNombre - 3), M, y + 3.3)
      doc.setFillColor(FONDO); doc.rect(M + wNombre, y, w, 4.4, 'F')
      if (b.valor > 0) { doc.setFillColor(color); doc.rect(M + wNombre, y, Math.max(0.6, (b.valor / max) * w), 4.4, 'F') }
      letra(8.6, true); doc.text(limpio(`${fmtSoles(b.valor)} (${fmtPct(b.parte)})`), ancho - M, y + 3.3, { align: 'right' })
      y += 6.6
    })
    y += 2
  }

  function grafico({ puntos: ps, nombres, f }: NonNullable<Bloque['serie']>) {
    const h = 46, x0 = M + 15, w = util - 15, max0 = Math.max(...ps.flatMap((p) => p.v), 1)
    const base10 = 10 ** Math.floor(Math.log10(max0 / 4))
    const paso = [1, 2, 2.5, 5, 10].map((f) => f * base10).find((v) => v * 4 >= max0) ?? max0 / 4
    const base = y + h
    for (let k = 0; k <= 4; k++) {
      const yy = base - (h * k) / 4
      doc.setDrawColor(LINEA); doc.setLineWidth(0.15); doc.line(x0, yy, x0 + w, yy)
      letra(6.8, false, GRIS); doc.text(f === 'soles' ? `S/ ${fmtInt(paso * k)}` : fmtQty(paso * k), x0 - 1.5, yy + 1, { align: 'right' })
    }
    const g = w / ps.length, b = Math.min(g * 0.38, 5), cada = Math.ceil(ps.length / 16)
    ps.forEach((p, i) => {
      const cx = x0 + g * (i + 0.5)
      p.v.forEach((v, j) => {
        const c = j ? PALETTE.amber : PALETTE.red, dx = p.v.length === 1 ? -b / 2 : j ? 0 : -b
        if (v > 0) { const hh = Math.max(0.3, (v / (paso * 4)) * h); doc.setFillColor(c); doc.rect(cx + dx, base - hh, b, hh, 'F') }
      })
      if (i % cada === 0) { letra(6.4, false, GRIS); doc.text(p.x, cx, base + 3.8, { align: 'center' }) }
    })
    y = base + 9
    if (nombres.length > 1) nombres.forEach((t, i) => { doc.setFillColor(i ? PALETTE.amber : PALETTE.red); doc.rect(M + i * 34, y - 2.4, 3, 3, 'F'); letra(7.6, false, GRIS); doc.text(t, M + 4.2 + i * 34, y) })
    y += 6
  }

  // ── portada
  let x = M
  if (logo) { const w = Math.min(16 * logo.proporcion, 42); doc.addImage(logo.datos, 'PNG', M, M - 3, w, w / logo.proporcion); x = M + w + 6 }
  letra(16, true, color); doc.text(limpio(r.titulo), x, M + 3)
  letra(10.5); doc.text(limpio(r.negocio), x, M + 8.6)
  letra(9, false, GRIS); doc.text(limpio(`Periodo: ${r.rango.detalle}`), x, M + 13.6)
  doc.setDrawColor(color); doc.setLineWidth(0.6); doc.line(M, M + 18, ancho - M, M + 18)
  y = M + 26

  titulo('Resumen')
  for (const f of r.resumen) {
    letra(9.4)
    const l: string[] = doc.splitTextToSize(limpio(f), util - 8)
    caben(l.length * 4.4 + 1.4)
    doc.setFillColor(color); doc.circle(M + 2, y - 0.2, 0.7, 'F')
    doc.text(l, M + 6, y + 1); y += l.length * 4.4 + 1.4
  }
  y += 3
  const wT = (util - 9) / 4
  caben(28)
  r.tarjetas.forEach((t, i) => {
    const tx = M + i * (wT + 3)
    doc.setDrawColor(LINEA); doc.setLineWidth(0.3); doc.roundedRect(tx, y, wT, 23, 2, 2, 'S')
    letra(7.8, true, GRIS); doc.text(cortar(t.titulo, wT - 6), tx + 3, y + 5)
    letra(13, true); doc.text(cortar(t.valor, wT - 6), tx + 3, y + 11.4)
    letra(6.8, false, GRIS); doc.text((doc.splitTextToSize(limpio(t.nota), wT - 6) as string[]).slice(0, 2), tx + 3, y + 16)
  })
  y += 28

  for (const b of r.bloques) {
    titulo(b.titulo, b.nota, b.serie ? 60 : 26)
    if (!b.filas.length) { letra(9, false, GRIS); doc.text('Sin datos en este periodo.', M + 4, y + 2); y += 8; continue }
    if (b.serie) { grafico(b.serie); if (!b.serie.conTabla) continue }
    const soloBarras = b.id === 'categorias' && b.soloBarras
    if (b.barras) barras(soloBarras ? b.barras : b.barras.slice(0, 5))   // si sigue la tabla, bastan las mayores
    if (soloBarras) { y += 2; continue }
    const total = filaTotal(b), muchas = !b.completo && b.filas.length > MAX_FILAS + 1
    const resto = muchas ? filaTotal({ cols: b.cols, filas: b.filas.slice(MAX_FILAS) }, `Otros ${fmtInt(b.filas.length - MAX_FILAS)}`) : null
    // sin columnas que sumen: se avisa cuántas filas faltan
    const extra = muchas ? resto ?? Object.fromEntries(b.cols.map((c, i) => [c.k, i ? '' : `y ${fmtInt(b.filas.length - MAX_FILAS)} más (en el Excel)`])) : null
    tabla(b.cols, b.filas.slice(0, muchas ? MAX_FILAS : undefined), total, 7.8, extra)
  }
  for (const t of ['compras', 'salidas'] as const) {
    const d = op.detalle?.[t]
    if (!d?.filas.length) continue
    titulo(`${TITULO_DETALLE[t]} (${fmtInt(d.total)})`)
    tabla(colsDetalle(t), d.filas, filaTotal({ cols: colsDetalle(t), filas: d.filas }), 7)
  }

  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i)
    doc.setDrawColor(LINEA); doc.setLineWidth(0.3); doc.line(M, alto - PIE, ancho - M, alto - PIE)
    letra(7.6, false, GRIS)
    doc.text(limpio(`Generado el ${fmtDate(new Date(), true)} por ${op.usuario}`), M, alto - PIE + 4.5)
    doc.text(`Página ${i} de ${n}`, ancho - M, alto - PIE + 4.5, { align: 'right' })
  }
  return doc
}
