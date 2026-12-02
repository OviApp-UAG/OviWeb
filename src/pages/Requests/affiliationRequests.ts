import type { ApiResult } from '../../api/types.ts'

export const statuses = [
  { value: 'PENDING', label: 'Pendientes', singular: 'Pendiente' },
  { value: 'APPROVED', label: 'Aprobadas', singular: 'Aprobada' },
  { value: 'REJECTED', label: 'Rechazadas', singular: 'Rechazada' },
  { value: 'CANCELLED', label: 'Canceladas', singular: 'Cancelada' },
] as const

export type RequestStatus = (typeof statuses)[number]['value']
type Participant = { id: string; nombre: string }

export type AffiliationRequest = {
  id: string
  version: number
  created_at: string
  updated_at: string
  kind: 'AFFILIATION' | 'WITHDRAWAL'
  ranch_id: string
  ranch_name?: string
  association_id: string
  resource_id: string
  resource_version: number
  evidence_ids: string[]
  status: RequestStatus
  requested_at: string
  requested_by: Participant | null
  resolved_at: string | null
  resolved_by: Participant | null
  motivo: string | null
  resolution_reason: string | null
  decision: Decision | null
  proposed_changes: { field: string; value: unknown }[]
}

export type Decision = 'APPROVE' | 'REJECT'

export type Affiliation = {
  id: string
  version: number
  ranch_id: string
  association_id: string
  status: 'PENDING' | 'ACTIVE' | 'WITHDRAWAL_PENDING' | 'ENDED' | 'REJECTED'
  shared_sections: string[]
  terms_version: string
  requested_by: Participant | null
  requested_at: string
  active_from: string | null
  withdrawal_requested_at: string | null
  withdrawal_due_at: string | null
  ended_at: string | null
  created_at: string
  updated_at: string
}

export type AffiliationResolution = { request: AffiliationRequest; resource: Affiliation }

const dateFormat = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City',
})

export function requestDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : dateFormat.format(date)
}

const calendarFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'UTC' })

export function ranchDate(value?: string | null) {
  const date = value ? new Date(`${value}T00:00:00Z`) : undefined
  return !date || Number.isNaN(date.getTime()) ? '—' : calendarFormat.format(date)
}

export function isInternalReference(value: string) {
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
}

export function confirmedResolutionReceipt({ receipt }: ApiResult<unknown>['meta'], operationId: string, resourceId: string, version: number) {
  return receipt?.operation_id === operationId && receipt.status === 'CONFIRMED' &&
    receipt.resource_id === resourceId && receipt.resource_version === version
}

export function confirmedAffiliationResolution(
  result: ApiResult<AffiliationResolution>, request: AffiliationRequest, decision: Decision, operationId: string,
) {
  const resolved = result.data?.request
  const affiliation = result.data?.resource
  const status = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED'
  const affiliationStatuses = request.kind === 'WITHDRAWAL' ? ['ENDED'] : decision === 'APPROVE' ?
    ['ACTIVE', 'WITHDRAWAL_PENDING', 'ENDED'] : ['REJECTED']
  if (resolved?.id !== request.id || resolved.association_id !== request.association_id || resolved.ranch_id !== request.ranch_id ||
    resolved.resource_id !== request.resource_id || resolved.kind !== request.kind || resolved.status !== status ||
    resolved.decision !== decision || !Number.isSafeInteger(resolved.version) || resolved.version <= request.version ||
    affiliation?.id !== request.resource_id || affiliation.association_id !== request.association_id ||
    affiliation.ranch_id !== request.ranch_id || !affiliationStatuses.includes(affiliation.status) ||
    !confirmedResolutionReceipt(result.meta, operationId, request.id, resolved.version)) return undefined
  return resolved
}

export function requestKind(kind: AffiliationRequest['kind']) {
  return kind === 'WITHDRAWAL' ? 'Baja de afiliación' : 'Alta de afiliación'
}

export function requestsPath(associationId: string, page: number, pageSize: number, status?: RequestStatus, ranchId?: string) {
  const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) })
  if (status) params.set('status', status)
  if (ranchId) params.set('ranch_id', ranchId)
  return `/associations/${encodeURIComponent(associationId)}/affiliation-requests/?${params}`
}

export async function findRequest(
  associationId: string,
  requestId: string,
  load: (path: string) => Promise<ApiResult<AffiliationRequest[]>>,
  signal: AbortSignal,
) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) return undefined
  for (let page = 1; ; page++) {
    signal.throwIfAborted()
    const { data, meta } = await load(requestsPath(associationId, page, 100))
    signal.throwIfAborted()
    const request = data.find((item) => item.association_id === associationId && item.id === requestId.toLowerCase())
    if (request || !meta.pagination?.has_next) return request
  }
}

export function requestDecision(associationId: string, request: AffiliationRequest, decision: Decision, reason: string, operationId: string) {
  const base = `/associations/${encodeURIComponent(associationId)}/affiliation-requests/${encodeURIComponent(request.id)}`
  const confirming = request.kind === 'WITHDRAWAL'
  return {
    path: confirming ? `${base}/confirm-withdrawal/` : `${base}/resolve/`,
    body: {
      operation_id: operationId,
      base_version: request.version,
      motivo: reason.trim(),
      ...(confirming ? {} : { decision }),
    },
  }
}
