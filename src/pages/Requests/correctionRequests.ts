import type { ApiResult } from '../../api/types.ts'
import type { RequestStatus } from './affiliationRequests.ts'
import { confirmedResolutionReceipt } from './affiliationRequests.ts'

export const correctionKinds = {
  BIRTH_CORRECTION: 'Corrección de parto',
  ANIMAL_CONSOLIDATION: 'Unificación de animales duplicados',
  DEATH_CORRECTION: 'Corrección de registro de muerte',
  DEATH_ANNULMENT: 'Anulación de registro de muerte',
} as const

type CorrectionKind = keyof typeof correctionKinds
export type CorrectionQuery = { page: number; status?: RequestStatus; kind?: CorrectionKind; ranchId?: string }
type Participant = { id: string; nombre: string }
type CorrectionBase = {
  id: string
  version: number
  created_at: string
  ranch_id: string
  ranch_name?: string | null
  resource_id: string
  resource_version: number
  status: RequestStatus
  motivo: string
  evidence_ids: string[]
  sin_evidencia_motivo: string | null
}

type InstitutionalCorrection = {
  association_id: string
  current_resource_version: number
  requested_by: Participant | null
  resolved_by: Participant | null
  resolved_at: string | null
  resolution_reason: string | null
  attention_due_at: string
  attention_overdue: boolean
  reminder_due: boolean
}

export type CorrectionRequest = CorrectionBase & ((InstitutionalCorrection & {
  kind: 'BIRTH_CORRECTION'
  madre_folio?: string | null
  birth_date?: string | null
  child_folios?: Record<string, string>
  proposed_changes: { field: string; value: unknown }[]
  escalation_due: boolean
  previous_request_id: string | null
}) | (InstitutionalCorrection & {
  kind: 'DEATH_CORRECTION' | 'DEATH_ANNULMENT'
  animal_id: string
  requested_at: string
  proposed_changes: { fecha_efectiva?: string; hora_efectiva?: string | null; causa?: string } | null
}) | {
  kind: 'ANIMAL_CONSOLIDATION'
  requester_id: string | null
  requested_by_name?: string | null
  resolved_by_name?: string | null
  canonical_folio?: string | null
  duplicate_folio?: string | null
  proposed_changes: { canonical_animal_id: string; duplicate_animal_id: string; canonical_version: number; duplicate_version: number }
  resolution: { decision: RequestStatus; motivo: string; resolved_by: string | null; resolved_at: string } | null
})

export function correctionListPath(associationId: string, query: CorrectionQuery, pageSize = 25) {
  const params = new URLSearchParams({ page: String(query.page), page_size: String(pageSize) })
  if (query.status) params.set('status', query.status)
  if (query.kind) params.set('kind', query.kind)
  if (query.ranchId) params.set('ranch_id', query.ranchId)
  return `/associations/${encodeURIComponent(associationId)}/correction-requests/?${params}`
}

type BirthCorrection = Extract<CorrectionRequest, { kind: 'BIRTH_CORRECTION' }>

export type BirthAuditEvent = {
  resource_type: string
  resource_id: string
  scope: string
  after_version: number | null
  changes: { field: string; after?: unknown }[]
}

export function birthTimeAuditPath(birth: BirthCorrection) {
  const scope = `/associations/${encodeURIComponent(birth.association_id)}/ranches/${encodeURIComponent(birth.ranch_id)}`
  const params = new URLSearchParams({ resource_type: 'PARTO', resource_id: birth.resource_id, page_size: '25' })
  return `${scope}/audit-events/?${params}`
}

export function reviewedBirthTime(events: readonly BirthAuditEvent[], birth: BirthCorrection) {
  for (const event of events) {
    if (event.resource_type.toUpperCase() !== 'PARTO' || event.resource_id !== birth.resource_id ||
      event.scope !== `ranch:${birth.ranch_id}` || event.after_version !== birth.current_resource_version) continue
    const value = event.changes.find(({ field }) => field === 'effective_time')?.after
    if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) continue
    const time = /^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))$/.exec(value)?.[1]
    if (time) return time
  }
}

export function belongsToCorrectionInbox(request: CorrectionRequest, associationId: string) {
  return Object.hasOwn(correctionKinds, request.kind) &&
    (request.kind === 'ANIMAL_CONSOLIDATION' || request.association_id === associationId)
}

export async function reloadCorrection(
  associationId: string,
  selected: Pick<CorrectionRequest, 'id' | 'kind' | 'ranch_id'>,
  load: (path: string) => Promise<ApiResult<CorrectionRequest[]>>,
  signal: AbortSignal,
) {
  for (let page = 1; ; page++) {
    signal.throwIfAborted()
    const { data, meta } = await load(correctionListPath(associationId, { page, ranchId: selected.ranch_id, kind: selected.kind }, 100))
    signal.throwIfAborted()
    const request = data.find((row) => row.id === selected.id && row.kind === selected.kind &&
      row.ranch_id === selected.ranch_id && belongsToCorrectionInbox(row, associationId))
    if (request || !meta.pagination?.has_next) return request
  }
}

export const correctionDecisions = [
  { value: 'APPROVE', label: 'Aprobar' },
  { value: 'REJECT', label: 'Rechazar' },
] as const

export function correctionResolution(associationId: string, request: CorrectionRequest) {
  const resourceVersion = request.kind === 'ANIMAL_CONSOLIDATION' ? request.resource_version : request.current_resource_version
  const changed = resourceVersion !== request.resource_version
  const scope = `/associations/${encodeURIComponent(associationId)}/ranches/${encodeURIComponent(request.ranch_id)}`
  return {
    path: `${scope}/correction-requests/${encodeURIComponent(request.id)}/resolve/`,
    resourceVersion,
    changed,
    decisions: changed ? correctionDecisions.filter(({ value }) => value === 'REJECT') : correctionDecisions,
  }
}

export function confirmsCorrection(result: ApiResult<unknown>, request: CorrectionRequest, operationId: string, decision: string) {
  const data = result.data
  if (!data || typeof data !== 'object') return false
  const resolved = request.kind !== 'ANIMAL_CONSOLIDATION' && 'request' in data ? data.request : data
  if (!resolved || typeof resolved !== 'object') return false
  const status = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED'
  return 'id' in resolved && resolved.id === request.id &&
    'ranch_id' in resolved && resolved.ranch_id === request.ranch_id &&
    (request.kind === 'ANIMAL_CONSOLIDATION' || ('association_id' in resolved && resolved.association_id === request.association_id)) &&
    'kind' in resolved && resolved.kind === request.kind &&
    'status' in resolved && resolved.status === status && 'version' in resolved &&
    typeof resolved.version === 'number' && resolved.version > request.version &&
    confirmedResolutionReceipt(result.meta, operationId, request.id, resolved.version)
}
