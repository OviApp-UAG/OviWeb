import type { OwnUser } from '../api/types.ts'
import type { PendingRequest, RecentActivity, SummaryData } from '../features/association/types.ts'
import type { DuplicateReview } from '../pages/DuplicateReviews/duplicateData.ts'
import type { AffiliationRequest } from '../pages/Requests/affiliationRequests.ts'
import type { CorrectionRequest } from '../pages/Requests/correctionRequests.ts'
import { json } from './support.ts'

type Birth = { id: string; ranch_id: string; ranch_name: string; created_at: string }

export async function demoSummary(scope: string, user: OwnUser, lookup: (url: URL) => Response | undefined) {
  async function list<T>(path: string, query = ''): Promise<T[]> {
    const url = new URL(`https://oviweb.local/associations/${scope}/${path}/?page_size=100${query}`)
    const response = lookup(url)
    if (!response?.ok) return []
    const envelope = await response.json() as { data: T[] }
    return envelope.data
  }
  const [active, affiliations, corrections, duplicates, births] = await Promise.all([
    list<unknown>('ranches', '&affiliation_status=ACTIVE'),
    list<AffiliationRequest>('affiliation-requests'),
    list<CorrectionRequest>('correction-requests', '&status=PENDING'),
    list<DuplicateReview>('duplicate-reviews', '&status=UNDER_REVIEW'),
    list<Birth>('birth-reviews'),
  ])
  function pending(id: string, ranchId: string, ranchName: string | null | undefined, type: string, title: string,
    created: string, href: string, overdue = false): PendingRequest {
    return { id, reference: '', title, type: { id: type, name: type, pluralName: type },
      ranch: { id: ranchId, name: ranchName || 'Rancho sin nombre disponible' }, receivedAt: created, firstAttentionOverdue: overdue, href }
  }
  const pendingRequests = [
    ...affiliations.filter((item) => item.status === 'PENDING').map((item) => pending(item.id, item.ranch_id, item.ranch_name,
      item.kind === 'AFFILIATION' ? 'Afiliación' : 'Baja', item.kind === 'AFFILIATION' ? 'Solicitud de incorporación' : 'Solicitud de baja',
      item.requested_at, `#solicitudes/${scope}/${item.id}`)),
    ...corrections.map((item) => pending(item.id, item.ranch_id, item.ranch_name, 'Corrección', 'Corrección de registro',
      item.created_at, '#solicitudes/correcciones', item.kind === 'BIRTH_CORRECTION' && item.attention_overdue)),
    ...duplicates.map((item) => pending(item.id, item.ranch_id, item.ranch_name, 'Duplicado', 'Posible duplicado de parto',
      item.created_at, '#solicitudes/duplicados')),
    ...births.map((item) => pending(item.id, item.ranch_id, item.ranch_name, 'Parto', 'Captura de parto por revisar', item.created_at, '#solicitudes/partos')),
  ].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
  const recentActivity = affiliations.flatMap((item): RecentActivity[] => item.resolved_at ? [{
    id: item.id, occurredAt: item.resolved_at, description: item.kind === 'AFFILIATION' ? 'Resolución de incorporación' : 'Resolución de baja',
    context: item.ranch_name, link: { href: `#solicitudes/${scope}/${item.id}`, label: 'Ver resolución' },
  }] : []).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, 5)
  return json({ activeRanchCount: active.length, currentUserId: user.id, pendingRequests, recentActivity } satisfies SummaryData)
}
