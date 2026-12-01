import type { ApiResult } from '../../api/types.ts'
import type { RequestStatus } from './affiliationRequests.ts'

export const correctionKinds = {
  BIRTH_CORRECTION: 'Corrección de parto',
  ANIMAL_CONSOLIDATION: 'Unificación de animales duplicados',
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

export type CorrectionRequest = CorrectionBase & ({
  kind: 'BIRTH_CORRECTION'
  association_id: string
  madre_folio?: string | null
  birth_date?: string | null
  child_folios?: Record<string, string>
  current_resource_version: number
  proposed_changes: { field: string; value: unknown }[]
  requested_by: Participant | null
  resolved_by: Participant | null
  resolved_at: string | null
  resolution_reason: string | null
  attention_due_at: string
  attention_overdue: boolean
  reminder_due: boolean
  escalation_due: boolean
  previous_request_id: string | null
} | {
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

export function belongsToCorrectionInbox(request: CorrectionRequest, associationId: string) {
  return request.kind === 'ANIMAL_CONSOLIDATION' || request.association_id === associationId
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
  const resourceVersion = request.kind === 'BIRTH_CORRECTION' ? request.current_resource_version : request.resource_version
  const changed = resourceVersion !== request.resource_version
  const scope = `/associations/${encodeURIComponent(associationId)}/ranches/${encodeURIComponent(request.ranch_id)}`
  return {
    path: `${scope}/correction-requests/${encodeURIComponent(request.id)}/resolve/`,
    resourceVersion,
    changed,
    decisions: changed ? correctionDecisions.filter(({ value }) => value === 'REJECT') : correctionDecisions,
  }
}
