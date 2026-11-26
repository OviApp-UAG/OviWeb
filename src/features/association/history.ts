export type HistoryActor = { id?: string; name: string }

export type InstitutionalMovement = {
  id: string
  occurredAt: string
  action: string
  actor: HistoryActor
  ranches: readonly { id: string; name: string }[]
  reference: string
  description: string
  reason?: string
  requestId?: string
  changes?: readonly { field: string; before: string; after: string }[]
}
