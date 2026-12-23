import {
  LayoutDashboard, Boxes, ShoppingCart, BarChart3, Settings,
  ArrowLeftRight, ArrowDownToLine, ArrowUpFromLine, ClipboardList, Package, FilePlus2, Building2,
  UtensilsCrossed, FileBarChart, CalendarDays, Carrot, ReceiptText, Scale, Beef, NotebookPen, CalendarCheck, type LucideIcon,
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
  { label: 'Calendario', icon: CalendarDays, href: '/calendario' },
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
    // consumo por área, mermas, ingresos con precio distinto) y el conteo: la lista de productos de cada
    // almacén con su plantilla para imprimir o descargar en Excel (pedido del usuario, 2026-12-16).
    label: 'Almacenes', icon: Boxes,
    items: [
      { href: '/almacenes', label: 'Resumen de almacenes' },
      // «Stock del día»: solo mientras el envío diario esté activo (lib/stock-dia.ts)
      ...(ENVIO_STOCK_DIA ? [{ href: '/almacenes/stock-diario', label: 'Stock del día' }] : []),
      { href: '/inventario/conteo', label: 'Conteo' },
    ],
  },
  {
    // utensilios de las áreas (mundo aparte del almacén): Logística ve todas las áreas, fija costos y recibe el reporte
    label: 'Utensilios', icon: UtensilsCrossed,
    items: [
      { href: '/utensilios', label: 'Utensilios por área' },
      { href: '/utensilios/historial', label: 'Historial de conteos' },
      { href: '/utensilios/personal', label: 'Personal' },
      { href: '/utensilios/reporte', label: 'Reporte del mes' },
    ],
  },
  {
    // pedidos diarios de las áreas a Compras (mundo aparte del almacén): Logística los ve y mantiene el catálogo
    label: 'Com. de verduras', icon: Carrot,
    items: [
      { href: '/pedidos', label: 'Compras por día' },
      { href: '/pedidos/resumen', label: 'Lo más pedido' },
      { href: '/pedidos/catalogo', label: 'Catálogo' },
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

/** Verduras y frutas de las áreas que piden (las de utensilios y Comedor). */
const PEDIDO_VERDURAS: NavModule = {
  label: 'Abastecimiento', icon: Carrot,
  items: [
    { href: '/pedidos', label: 'Pedido' },
    { href: '/pedidos/catalogo', label: 'Catálogo' },
    { href: '/pedidos/historial', label: 'Historial' },
  ],
}

/** Menú de cada ÁREA (Salón, Bar, Repostería, Azafate, Cocina): sus utensilios, conteo, roturas y el reporte del mes. */
export const NAV_UTENSILIOS: NavModule[] = [
  PEDIDO_VERDURAS,
  {
    label: 'Utensilios', icon: UtensilsCrossed,
    items: [
      { href: '/utensilios', label: 'Mis utensilios' },
      { href: '/utensilios/conteo', label: 'Conteo' },
      { href: '/utensilios/historial', label: 'Historial de conteos' },
      { href: '/utensilios/personal', label: 'Personal' },
    ],
  },
  { label: 'Reporte del mes', icon: FileBarChart, href: '/utensilios/reporte' },
]

/** Menú de CONTABILIDAD: los proveedores y las compras de verduras. */
export const NAV_CONTABILIDAD: NavModule[] = [
  { label: 'Proveedores', icon: Building2, href: '/proveedores' },
  { label: 'Compras diarias', icon: Carrot, href: '/pedidos' },
]

/** Pedidos de verduras y frutas: Comedor (solo pide), Compras (lista sumada) y Producción (pesa y reparte; además, carnes, papa y su reporte). */
const NAV_PEDIDOS: NavModule[] = [PEDIDO_VERDURAS]
const NAV_COMPRAS: NavModule[] = [
  { label: 'Lista de compras', icon: ShoppingCart, href: '/pedidos' },
  { label: 'Registrar precios', icon: ReceiptText, href: '/pedidos/compras' },
]
const NAV_PRODUCCION: NavModule[] = [
  { label: 'Recepción de verduras', icon: Scale, href: '/pedidos' },
  {
    // la hojita de cada mañana descuenta sola el kardex; ahí se registra lo que ingresa, las otras salidas y el conteo
    label: 'Carnes', icon: Beef,
    items: [
      { href: '/produccion/venta', label: 'Venta del día' },
      { href: '/produccion/kardex', label: 'Kardex de carnes' },
      { href: '/produccion/carnes', label: 'Compra de carnes' },
    ],
  },
  { label: 'Papa', icon: NotebookPen, href: '/produccion/papa' },
  { label: 'Diagrama', icon: CalendarCheck, href: '/produccion/diagrama' },
  { label: 'Reportes', icon: BarChart3, href: '/produccion/reportes' },
]

export const navDe = (panel: Panel) =>
  panel === 'almacen' ? NAV_ALMACEN : panel === 'area' ? NAV_AREA : panel === 'contabilidad' ? NAV_CONTABILIDAD
    : panel === 'utensilios' ? NAV_UTENSILIOS : panel === 'pedidos' ? NAV_PEDIDOS : panel === 'compras' ? NAV_COMPRAS
    : panel === 'produccion' ? NAV_PRODUCCION : NAV

/** ¿La ruta actual corresponde a este enlace? (incluye sus fichas de detalle: /compras/123) */
export function rutaActiva(pathname: string, href: string) {
  if (href === '/pedidos' && /^\/pedidos\/(verificar|repartir|detalle)\//.test(pathname)) return true   // el detalle de la primera pantalla
  if (href === '/' || href === '/inventario' || href === '/almacenes' || href === '/utensilios' || href === '/pedidos') return pathname === href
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
