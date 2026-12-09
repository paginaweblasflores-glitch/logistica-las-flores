import {
  LayoutDashboard, Boxes, ShoppingCart, BarChart3, Settings,
  ArrowLeftRight, ArrowDownToLine, ArrowUpFromLine, ClipboardList, Package, FilePlus2, FolderOpen, Building2, Landmark,
  UtensilsCrossed, GlassWater, ClipboardCheck, FileBarChart, type LucideIcon,
} from 'lucide-react'
import type { Panel } from '@/lib/panel'
import { ENVIO_STOCK_DIA } from '@/lib/stock-dia'

/** Sub-pantalla dentro de un módulo desplegable */
export type NavLink = { href: string; label: string }
/**
 * Un módulo del menú: o es un enlace directo (`href`) o un desplegable con sub-pantallas (`items`).
 * Regla: se usa desplegable solo cuando el módulo tiene varias pantallas y estas se usan con menos
 * frecuencia que la principal (la primera de la lista es siempre la pantalla principal).
 */
export type NavModule = { label: string; icon: LucideIcon; href?: string; items?: NavLink[] }

export const NAV: NavModule[] = [
  { label: 'Panel principal', icon: LayoutDashboard, href: '/' },
  {
    label: 'Compras', icon: ShoppingCart,
    // en el orden del flujo: requerimiento → cotización → orden de compra; luego las consultas de apoyo
    items: [
      { href: '/requerimientos', label: 'Requerimientos' },
      { href: '/cotizaciones', label: 'Cotizaciones' },
      { href: '/compras', label: 'Órdenes de compra' },
      { href: '/proveedores', label: 'Proveedores' },
      { href: '/precios', label: 'Trazabilidad de precios' },
      { href: '/transporte', label: 'Transporte' },
    ],
  },
  {
    // Logística no opera los almacenes: los supervisa. Un resumen gerencial (valor, mínimos,
    // consumo por área, mermas, ingresos con precio distinto) y, para el detalle, el Kardex y FIFO.
    // Los vencimientos son solo de los almacenes.
    label: 'Almacenes', icon: Boxes,
    items: [
      { href: '/almacenes', label: 'Resumen de almacenes' },
      // «Stock del día»: solo mientras el envío diario esté activo (lib/stock-dia.ts)
      ...(ENVIO_STOCK_DIA ? [{ href: '/almacenes/stock-diario', label: 'Stock del día' }] : []),
      { href: '/inventario/kardex', label: 'Kardex' },
      { href: '/inventario/lotes', label: 'Vencimientos' },
    ],
  },
  {
    // utensilios de las áreas (mundo aparte del almacén): Logística ve todas las áreas, fija costos y recibe el reporte
    label: 'Utensilios', icon: UtensilsCrossed,
    items: [
      { href: '/utensilios', label: 'Utensilios por área' },
      { href: '/utensilios/reporte', label: 'Reporte del mes' },
    ],
  },
  { label: 'Reportes', icon: BarChart3, href: '/reportes' },
  { label: 'Configuración', icon: Settings, href: '/configuracion' },
]

/** Menú del panel de ALMACÉN (un negocio): registra el día a día; Logística lo consulta. */
export const NAV_ALMACEN: NavModule[] = [
  { label: 'Panel del almacén', icon: LayoutDashboard, href: '/' },
  // en el orden de uso: lo que se registra a diario arriba; el catálogo, una vez cargado, se toca poco.
  // Entradas, salidas y traspasos: cada uno con su formulario, su historial y su numeración (E-00001 / S-00001)
  { label: 'Entradas', icon: ArrowDownToLine, href: '/entradas' },
  { label: 'Salidas', icon: ArrowUpFromLine, href: '/salidas' },
  { label: 'Traspasos', icon: ArrowLeftRight, href: '/traslados' },
  {
    label: 'Inventario', icon: Boxes,
    items: [
      { href: '/inventario', label: 'Stock actual' },
      // el Kardex de cada producto se abre desde su fila en Stock o desde su ficha (la lista general repetía Entradas/Salidas)
      { href: '/inventario/lotes', label: 'Vencimientos' },
    ],
  },
  { label: 'Requerimientos', icon: ClipboardList, href: '/requerimientos' },
  // la ficha de cada producto (nombre, unidad, código, mínimo, foto); las cantidades están en Inventario
  { label: 'Catálogo', icon: Package, href: '/productos' },
  { label: 'Reportes', icon: BarChart3, href: '/reportes' },
]

/** Menú del panel de JEFES DE ÁREA: solo requerimientos. */
export const NAV_AREA: NavModule[] = [
  { label: 'Nuevo requerimiento', icon: FilePlus2, href: '/requerimientos/nuevo' },
  { label: 'Requerimientos enviados', icon: ClipboardList, href: '/requerimientos' },
]

/** Menú de cada ÁREA (Salón, Bar, Repostería, Azafate, Cocina): sus utensilios, conteo, roturas y el reporte del mes. */
export const NAV_UTENSILIOS: NavModule[] = [
  { label: 'Mis utensilios', icon: UtensilsCrossed, href: '/utensilios' },
  { label: 'Registrar rotura', icon: GlassWater, href: '/utensilios/rotura' },
  { label: 'Conteo', icon: ClipboardCheck, href: '/utensilios/conteo' },
  { label: 'Reporte del mes', icon: FileBarChart, href: '/utensilios/reporte' },
]

/** Menú de CONTABILIDAD: solo los documentos de las compras. */
export const NAV_CONTABILIDAD: NavModule[] = [
  { label: 'Inicio', icon: LayoutDashboard, href: '/' },
  { label: 'Carpetas de compra', icon: FolderOpen, href: '/carpetas' },
  { label: 'Proveedores', icon: Building2, href: '/proveedores' },
  { label: 'Informe al Directorio', icon: Landmark, href: '/reportes/directorio' },
]

export const navDe = (panel: Panel) =>
  panel === 'almacen' ? NAV_ALMACEN : panel === 'area' ? NAV_AREA : panel === 'contabilidad' ? NAV_CONTABILIDAD
    : panel === 'utensilios' ? NAV_UTENSILIOS : NAV

/** ¿La ruta actual corresponde a este enlace? (incluye sus fichas de detalle: /compras/123) */
export function rutaActiva(pathname: string, href: string) {
  if (href === '/' || href === '/inventario' || href === '/almacenes' || href === '/utensilios') return pathname === href
  return pathname === href || pathname.startsWith(href + '/')
}

/**
 * Pantallas donde el selector Global / Restaurante / Hotel realmente filtra la información.
 * En el resto (fichas de detalle, formularios, maestros, configuración) se oculta para no confundir.
 */
export const RUTAS_CON_AMBITO = new Set([
  '/', '/inventario', '/inventario/kardex', '/inventario/lotes', '/entradas', '/salidas', '/almacenes',
  '/traslados',
  '/requerimientos', '/cotizaciones', '/compras', '/transporte', '/ingresos',
  '/reportes', '/productos',
])
