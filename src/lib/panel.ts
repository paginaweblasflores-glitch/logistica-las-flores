/**
 * Paneles del sistema (misma base de datos, distinto trabajo):
 *  - logística: Fernanda y jefatura. Ve ambos negocios. Gestiona requerimientos, compras e indicadores.
 *    En lo operativo del almacén solo CONSULTA.
 *  - almacén: un usuario por negocio (Almacén Las Flores / Almacén Umaru). Registra entradas, salidas,
 *    traspasos, recepción de compras y su catálogo local.
 *  - área: usuario compartido «Requerimientos» (el personal rota). Solo crea requerimientos y ve su estado.
 *  - contabilidad: usuario «Jefe Contable Las Flores». Por ahora solo consulta Proveedores (tabla, filtros y datos);
 *    las carpetas de compra y el registro de comprobantes existen, pero no se le muestran (pedido 2026-12-19).
 *  - utensilios: un usuario por área (Salón, Bar, Repostería, Azafate, Cocina). Solo los utensilios de su área:
 *    conteo (stock real), roturas con sus involucrados y el reporte del mes. Logística ve todas las áreas y fija
 *    los costos. Es un mundo aparte del almacén: tablas propias (utensilio_*), nada de productos ni stock.
 *  - pedidos de verduras y frutas (/pedidos, mundo aparte del almacén): los usuarios de utensilios piden para su área;
 *    «pedidos» (Comedor) solo pide; «compras» ve la lista sumada y pone precios; «produccion» (Roly y matadero) pesa,
 *    reparte y da su conformidad; contabilidad ve el total del día y Logística, la tabla completa con sus gráficos.
 *  - produccion (/produccion): venta del día, kardex y compra de carnes, papa, diagrama y su reporte (tablas prod_*).
 * Conteos del almacén, descuentos de conteo y bebidas viven en otro sistema (conteo-las-flores).
 */
export type Panel = 'logistica' | 'almacen' | 'area' | 'contabilidad' | 'utensilios' | 'pedidos' | 'compras' | 'produccion'

export const panelDe = (rol: string): Panel =>
  rol === 'almacen' ? 'almacen' : rol === 'jefe_area' ? 'area' : rol === 'contabilidad' ? 'contabilidad'
    : rol === 'utensilios' ? 'utensilios' : rol === 'pedidos_area' ? 'pedidos' : rol === 'compras_verduras' ? 'compras'
    : rol === 'produccion' ? 'produccion' : 'logistica'

/** Paneles que solo trabajan con los pedidos de verduras. */
const soloPedidos = (panel: Panel) => panel === 'pedidos' || panel === 'compras' || panel === 'produccion'

/** Pantalla de inicio de cada panel. */
export const inicioDe = (panel: Panel) => (panel === 'area' ? '/requerimientos' : panel === 'utensilios' ? '/utensilios' : panel === 'contabilidad' ? '/proveedores' : soloPedidos(panel) ? '/pedidos' : '/')

/** Rutas que solo abre Logística. */
const SOLO_LOGISTICA = [
  '/cotizaciones', '/proveedores', '/precios', '/transporte',
  '/configuracion', '/compras/nueva', '/almacenes', '/utensilios', '/calendario', '/pedidos',
]
/** Lo que registra solo el jefe de cada área (Logística consulta y fija costos). */
const SOLO_AREA_UTENSILIOS = ['/utensilios/conteo']
/** Rutas de registro que solo abre el almacén (Logística solo consulta). */
const SOLO_ALMACEN = ['/entradas/nueva', '/salidas/nueva', '/traslados/nuevo', '/ingresos/nuevo', '/productos']   // el catálogo es de los almacenes

const coincide = (path: string, base: string) => path === base || path.startsWith(base + '/')
/** El historial de verduras es de las áreas que piden; el catálogo, de ellas y de Logística. */
const HISTORIAL_DE_AREA = '/pedidos/historial'
const PEDIDOS_DE_AREA = ['/pedidos/catalogo', HISTORIAL_DE_AREA]
/** Las compras cerradas, con sus precios: solo Compras. */
const PEDIDOS_DE_COMPRAS = '/pedidos/compras'
/** Verificar lo recibido y repartirlo: solo Producción. */
const PEDIDOS_DE_PRODUCCION = ['/pedidos/verificar', '/pedidos/repartir']
const esPedidoDeArea = (path: string) => path === '/pedidos' || PEDIDOS_DE_AREA.some((b) => coincide(path, b))

/** Contabilidad: solo consulta los proveedores y las compras de verduras ya conformes. */
const esDeContabilidad = (path: string) => path === '/pedidos' || coincide(path, '/pedidos/detalle') || coincide(path, '/proveedores') && !coincide(path, '/proveedores/nuevo')

export function rutaPermitida(panel: Panel, path: string | null) {
  if (!path) return true
  if (path === '/cuenta') return true   // «Mi cuenta» (instalar la app): todos los paneles
  if (panel === 'pedidos') return esPedidoDeArea(path)
  if (panel === 'compras') return path === '/pedidos' || coincide(path, PEDIDOS_DE_COMPRAS)
  if (coincide(path, '/produccion')) return panel === 'produccion'   // carnes, papa, diagrama y su reporte: solo Producción
  if (panel === 'produccion') return path === '/pedidos' || PEDIDOS_DE_PRODUCCION.some((b) => coincide(path, b))
  if (panel === 'utensilios') return coincide(path, '/utensilios') || esPedidoDeArea(path)
  if (panel === 'area') return coincide(path, '/requerimientos')
  if (panel === 'contabilidad') return esDeContabilidad(path)
  if (panel === 'almacen') return !SOLO_LOGISTICA.some((b) => coincide(path, b))
  return ![...SOLO_ALMACEN, HISTORIAL_DE_AREA, PEDIDOS_DE_COMPRAS, ...PEDIDOS_DE_PRODUCCION].some((b) => coincide(path, b)) && !SOLO_AREA_UTENSILIOS.some((b) => coincide(path, b))
}

/** Lo que dice debajo de «Las Flores» en la barra lateral. */
export const subtituloDe = (panel: Panel, negocio?: string | null) =>
  panel === 'almacen' ? `Almacén ${negocio === 'UM' ? 'Umaru' : 'Las Flores'}` : panel === 'area' ? 'Requerimientos'
    : panel === 'contabilidad' ? 'Contabilidad' : panel === 'utensilios' ? 'Utensilios y roturas'
    : panel === 'pedidos' ? 'Pedidos' : panel === 'compras' ? 'Compras' : panel === 'produccion' ? 'Producción' : 'Logística'
