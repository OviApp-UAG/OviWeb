import type { PendingRequest } from './types'

export type RequestAction =
  | { type: 'assign'; reviewerId: string }
  | { type: 'attend' }
  | { type: 'approve' | 'reject'; reason: string }

export type AssociationRequest = PendingRequest & {
  submittedBy: string
  original: string
  proposed: string
  originalRecordHref?: string
  evidence?: { name: string; href?: string; attachedAt?: string }
  record: { field: string; animal: string; mother?: string; birthDate?: string; reason: string }
  assignedAt?: string
  resolution?: { result: 'Aprobada' | 'Rechazada' | 'Cancelada'; reason: string; occurredAt: string; by: string }
}

export function requestHref(id: string, associationId?: string) {
  const scope = associationId ? `${encodeURIComponent(associationId)}/` : ''
  return `#solicitudes/${scope}${encodeURIComponent(id)}`
}

export function optionsFor(items: readonly PendingRequest[], select: (item: PendingRequest) => { id: string; name: string } | undefined) {
  const options = new Map<string, string>()
  for (const item of items) {
    const option = select(item)
    if (option) options.set(option.id, option.name)
  }
  return [...options].sort(([, first], [, second]) => first.localeCompare(second, 'es-MX'))
}
