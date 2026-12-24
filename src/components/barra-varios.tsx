import { X } from 'lucide-react'

/** Arriba de una lista donde se eligen varios seguidos: cuántos van y la X para cerrarla. */
export function BarraVarios({ agregados, onCerrar }: { agregados: number; onCerrar: () => void }) {
  return (
    <div className="flex h-10 items-center justify-between border-b border-line bg-sand pl-3 text-sm font-semibold text-leaf-600">
      <span aria-live="polite">{agregados > 0 && `${agregados} ${agregados === 1 ? 'agregado' : 'agregados'}`}</span>
      {/* sin quitarle el cursor al campo */}
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onCerrar} title="Cerrar" aria-label="Cerrar la lista"
              className="grid size-10 place-items-center text-ink-700 hover:bg-brand-50 hover:text-brand-600"><X className="size-5" /></button>
    </div>
  )
}
