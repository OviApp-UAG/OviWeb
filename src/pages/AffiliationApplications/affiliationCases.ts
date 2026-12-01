import { useResource } from '../../api/useResource'
import { requestsPath } from '../Requests/affiliationRequests'
import type { AffiliationRequest, RequestStatus } from '../Requests/affiliationRequests'

export function useAffiliationCases(associationId: string | undefined, kind: AffiliationRequest['kind'], page: number, status: RequestStatus, revision: number) {
  const resource = useResource<AffiliationRequest[]>(associationId ? requestsPath(associationId, page, 25, status) : undefined, revision)
  return {
    loading: resource.loading,
    error: resource.error,
    pagination: resource.result?.meta.pagination,
    rows: resource.result?.data.filter((item) => item.kind === kind && item.association_id === associationId),
  }
}

type RanchName = { id: string; nombre: string; affiliation: { association_id: string } }

export function useScopedRanchNames(associationId: string, enabled: boolean) {
  const resource = useResource<RanchName[]>(enabled ? `/associations/${encodeURIComponent(associationId)}/ranches/?page_size=100` : undefined)
  return (id: string) => resource.result?.data.find((ranch) => ranch.id === id && ranch.affiliation.association_id === associationId)?.nombre || 'Nombre no disponible'
}
