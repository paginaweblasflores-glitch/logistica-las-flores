@AGENTS.md

# Reglas del proyecto

## Reutilizar componentes (no crear otros parecidos)
Antes de escribir un botón, modal, lista o campo, revise `src/components/` y copie cómo lo hace una pantalla del
almacén. Todos los módulos deben comportarse igual.
- Formularios: `ActionForm` + `SubmitButton`. Al editar, `soloConCambios` («Guardar cambios» y «Cancelar» aparecen
  solo si algo cambió). Al agregar, `listo`. Para confirmar, la prop `confirm`.
- Confirmar algo que no es un formulario: `ConfirmarDialogo`; botón apagado: clase `APAGADO` (ambos en `submit-button.tsx`).
- Elegir de una lista: `Combobox` / `Select` (con `agregar`) / `ComboInput`. Anular con motivo: `AnularConMotivo`.
- Pantalla: `PageHeader`, `Section`, `Table`/`Th`/`Td`, `FilterBar`/`FilterField`, `EmptyState`, `Note`, `Badge`,
  `LinkButton`, `btnClass`, `ProductoFoto`, `PrintButton`, `ReportExport`, `Pagination` (en `ui.tsx` y `components/`).
- Si de verdad falta algo, se crea como componente compartido en `src/components/`, no dentro del módulo.
