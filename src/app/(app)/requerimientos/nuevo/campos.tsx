'use client'

import { useState } from 'react'
import { PenLine, Trash2 } from 'lucide-react'
import type { Opcion } from '@/lib/queries'
import { btnClass } from '@/components/ui'
import { Select } from '@/components/select'
import { Sello } from '../sello'
import { useBorrador } from '@/components/borrador'

/** Negocio y área: las áreas se filtran por el negocio elegido (más las compartidas). */
export function NegocioArea({ locales, areas, localDefault }: { locales: Opcion[]; areas: Opcion[]; localDefault?: string }) {
  const [local, setLocal] = useState(useBorrador('local') ?? localDefault ?? '')
  const opciones = areas.filter((a) => !a.local_id || a.local_id === local)
  return (
    <>
      <label className="md:col-span-2"><span className="label">Negocio (empresa) <span className="req">*</span></span>
        <Select name="local" required value={local} onChange={setLocal} options={locales} placeholder="Seleccione…" />
      </label>
      <label><span className="label">Área solicitante <span className="req">*</span></span>
        <Select key={local} name="area" required disabled={!local} options={opciones} placeholder={local ? 'Seleccione…' : 'Elija el negocio primero'} agregar="area" local={local || null} />
      </label>
    </>
  )
}

/**
 * Quien solicita y su firma: un clic en «Firmar» pone el sello con el nombre escrito en «Responsable que solicita».
 * Si después cambia el nombre, la firma se quita (hay que firmar de nuevo). La hora la pone el servidor al enviar.
 */
export function SolicitanteFirma() {
  const [nombre, setNombre] = useState(useBorrador('solicitante') ?? '')
  const [firmado, setFirmado] = useState(useBorrador('firmado') ?? '')
  const [error, setError] = useState('')
  const limpio = nombre.trim().toUpperCase()
  const vigente = !!firmado && firmado === limpio

  function firmar() {
    if (!limpio) { setError('Escriba primero el nombre en «Responsable que solicita».'); return }
    setError('')
    setFirmado(limpio)
  }

  return (
    <>
      <label><span className="label">Responsable que solicita <span className="req">*</span></span>
        <input name="solicitante" required value={nombre} onChange={(e) => { setNombre(e.target.value); setError('') }} className="field" placeholder="Nombres y apellidos" /></label>
      <label><span className="label">Cargo</span><input name="cargo" className="field" placeholder="Jefe de cocina, administrador…" /></label>
      {/* al final de los datos */}
      <div className="order-last md:col-span-3">
        <span className="label">Firma de quien solicita</span>
        <input type="hidden" name="firmado" value={vigente ? firmado : ''} />
        <div className="flex min-h-12 flex-wrap items-center gap-3">
          {vigente
            ? <><Sello accion="Firmado" nombre={firmado} />
                <button type="button" className={btnClass('ghost', 'sm')} onClick={() => setFirmado('')}><Trash2 className="size-3.5" /> Quitar firma</button></>
            : <button type="button" className={btnClass('outline')} onClick={firmar}><PenLine className="size-4" /> Firmar</button>}
          {error && <span role="alert" className="text-xs font-semibold text-brand-700">{error}</span>}
        </div>
      </div>
    </>
  )
}
