// Datos de presentación del Resumen, independientes de la respuesta de la API.
export type SummaryData = {
  activeRanchCount: number
  currentUserId?: string
  pendingRequests: readonly PendingRequest[]
  recentActivity: readonly RecentActivity[]
}

export type PendingRequest = {
  id: string
  reference: string
  title: string
  type: { id: string; name: string; pluralName: string }
  ranch: { id: string; name: string }
  responsible?: { id: string; name: string }
  receivedAt: string
  firstAttentionOverdue: boolean
  firstAttendedAt?: string
  href?: string
}

export type RecentActivity = {
  id: string
  occurredAt: string
  description: string
  context?: string
  link?: { href: string; label: string }
  requestId?: string
}
