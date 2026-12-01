export const duplicateStatuses = [
  { value: 'UNDER_REVIEW', label: 'En revisión' },
  { value: 'LINKED_DUPLICATE', label: 'Enlazados como duplicados' },
  { value: 'ADMITTED_DISTINCT', label: 'Admitidos como distintos' },
] as const

export const duplicateDecisions = [
  { value: 'LINK_DUPLICATE', label: 'Confirmar y enlazar como duplicado' },
  { value: 'ADMIT_DISTINCT', label: 'Reconocer como un parto distinto' },
] as const

export type DuplicateStatus = (typeof duplicateStatuses)[number]['value']

export type CapturedOffspring = {
  client_ref: string
  folio: string | null
  sexo: string
  condicion_nacimiento: string
  raza_codigo: string | null
  color_codigo: string | null
  peso_nacimiento_kg: string | number | null
}

export type BirthSubmission = {
  status: string
  actor_id: string | null
  fecha_efectiva: string | null
  instante_efectivo: string | null
  gestacion_id: string | null
  responsable_id: string | null
  evidence_ids: string[]
  crias: CapturedOffspring[]
  parto_id?: string | null
  revision_institucional?: boolean
}

export type DuplicateReview = {
  id: string
  version: number
  created_at: string
  ranch_id: string
  ranch_name: string
  association_id: string
  madre_id: string
  status: DuplicateStatus
  coincidencia: 'PREGNANCY' | 'MOTHER_DATE'
  captura: BirthSubmission & { receipt: { received_at: string } }
  primer_envio: BirthSubmission & { id: string; tipo: 'BIRTH' | 'REVIEW'; version: number; created_at: string }
  resolucion: null | {
    decision: (typeof duplicateDecisions)[number]['value']
    motivo: string
    resolved_by: string
    resolved_at: string
    first_resource_version: number
  }
}

export function duplicateReviewsPath(associationId: string, page: number, status: DuplicateStatus) {
  const params = new URLSearchParams({ page: String(page), page_size: '25', status })
  return `/associations/${encodeURIComponent(associationId)}/duplicate-reviews/?${params}`
}

export function duplicateResolutionPath(associationId: string, ranchId: string, reviewId: string) {
  return `/associations/${encodeURIComponent(associationId)}/ranches/${encodeURIComponent(ranchId)}/duplicate-reviews/${encodeURIComponent(reviewId)}/resolve/`
}

export function duplicateResolutionMessage(result: unknown, review: DuplicateReview) {
  if (typeof result === 'object' && result && 'id' in result && result.id === review.id &&
    'ranch_id' in result && result.ranch_id === review.ranch_id && 'status' in result) {
    if (result.status === 'LINKED_DUPLICATE') return 'La captura se enlazó como duplicada.'
    if (result.status === 'ADMITTED_DISTINCT') return 'La captura se reconoció como un parto distinto.'
  }
  return 'Actualizamos la bandeja para comprobar la resolución.'
}
