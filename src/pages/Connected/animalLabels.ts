const dateOnly = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'UTC' })
const dateTime = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })

export function dateLabel(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) return '—'
  return (value.length === 10 ? dateOnly : dateTime).format(date)
}

export const animalSex: Record<string, string> = { MALE: 'Macho', FEMALE: 'Hembra', UNDETERMINED: 'Sin determinar' }
export const animalStage: Record<string, string> = { SUCKLING: 'Lactante', REARING: 'Recría', YOUNG: 'Joven', ADULT: 'Adulto', OLDER: 'Mayor' }
export const animalRegistry: Record<string, string> = { COMPLETE: 'Completo', PROVISIONAL: 'Provisional', EVIDENCE_PENDING: 'Falta evidencia', UNDER_REVIEW: 'En revisión', ANNULLED: 'Anulado' }
export const animalInventory: Record<string, string> = { ACTIVE: 'En el rancho', TRANSFER_PENDING: 'Traslado pendiente', EXITED: 'Salió del rancho', MISSING: 'Extraviado', DEAD: 'Muerto', SLAUGHTERED: 'Sacrificado', ANNULLED: 'Anulado' }

export function animalLabel(animal: { folio: string | null; sexo: string; fecha_nacimiento: string | null }) {
  if (animal.folio) return animal.folio
  return ['Sin folio', animalSex[animal.sexo], animal.fecha_nacimiento && dateLabel(animal.fecha_nacimiento)].filter(Boolean).join(' · ')
}
