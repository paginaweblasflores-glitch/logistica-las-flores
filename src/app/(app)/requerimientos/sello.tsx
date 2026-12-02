import { fmtDate } from '@/lib/format'

/** Sello verde de la hoja: «Firmado por…» (quien solicita) o «Aprobado por…» (quien aprueba), con su fecha y hora. */
export function Sello({ accion, nombre, fecha }: { accion: string; nombre: string; fecha?: string | null }) {
  return (
    <span className="rounded border-2 border-leaf-600 px-3 py-1.5 text-center text-xs font-bold tracking-wide text-leaf-600 uppercase">
      {accion} por {nombre}
      {fecha && <span className="block text-[10px] font-semibold normal-case">{fmtDate(fecha, true)}</span>}
    </span>
  )
}
