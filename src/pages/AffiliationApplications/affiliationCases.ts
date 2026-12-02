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
