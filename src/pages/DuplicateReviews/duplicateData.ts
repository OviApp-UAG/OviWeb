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

export const sexLabel: Readonly<Record<string, string>> = {
  MALE: 'Macho', FEMALE: 'Hembra', UNDETERMINED: 'Sin determinar', UNKNOWN: 'Sin determinar',
}
export const birthConditionLabel: Readonly<Record<string, string>> = { LIVE: 'Nacido vivo', STILLBORN: 'Nacido muerto' }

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
  actor_name?: string | null
  responsible_name?: string | null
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
  madre_folio?: string | null
  status: DuplicateStatus
  coincidencia: 'PREGNANCY' | 'MOTHER_DATE'
  captura: BirthSubmission & { receipt: { received_at: string } }
  primer_envio: BirthSubmission & { id: string; tipo: 'BIRTH' | 'REVIEW'; version: number; created_at: string }
  resolucion: null | {
    decision: (typeof duplicateDecisions)[number]['value']
    motivo: string
    resolved_by: string
    resolved_by_name?: string | null
    resolved_at: string
    first_resource_version: number
  }
}

export function birthDifferences(first: BirthSubmission, second: BirthSubmission) {
  const differences: string[] = []
  if (first.fecha_efectiva !== second.fecha_efectiva) differences.push('Fecha del parto')
  else if (first.instante_efectivo !== second.instante_efectivo &&
    (!first.instante_efectivo || !second.instante_efectivo || Date.parse(first.instante_efectivo) !== Date.parse(second.instante_efectivo))) {
    differences.push('Hora del parto')
  }
  if (first.crias.length !== second.crias.length) differences.push('Número de crías')
  else {
    const offspring = (birth: BirthSubmission) => birth.crias.map((child) => JSON.stringify([
      child.folio?.trim().toUpperCase() || null, child.sexo || null, child.condicion_nacimiento || null,
      child.raza_codigo || null, child.color_codigo || null,
      child.peso_nacimiento_kg == null ? null : Number(child.peso_nacimiento_kg),
    ])).sort()
    const firstOffspring = offspring(first)
    if (offspring(second).some((child, index) => child !== firstOffspring[index])) differences.push('Datos de las crías')
  }
  return differences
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
    'ranch_id' in result && result.ranch_id === review.ranch_id && 'status' in result &&
    'version' in result && typeof result.version === 'number' && result.version > review.version &&
    'resolucion' in result && result.resolucion && typeof result.resolucion === 'object' && 'decision' in result.resolucion) {
    if (result.status === 'LINKED_DUPLICATE' && result.resolucion.decision === 'LINK_DUPLICATE') return 'La captura se enlazó como duplicada.'
    if (result.status === 'ADMITTED_DISTINCT' && result.resolucion.decision === 'ADMIT_DISTINCT') return 'La captura se reconoció como un parto distinto.'
  }
}

export function confirmsDuplicateResolution(result: unknown, review: DuplicateReview, decision: string) {
  return Boolean(duplicateResolutionMessage(result, review) && typeof result === 'object' && result &&
    'resolucion' in result && result.resolucion && typeof result.resolucion === 'object' &&
    'decision' in result.resolucion && result.resolucion.decision === decision)
}
