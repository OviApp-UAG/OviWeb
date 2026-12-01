import type { Membership } from '../api/types'

export function hasGrant(membership: Membership | undefined, grant: string): boolean {
  return Array.isArray(membership?.permissions) && membership.permissions.includes(grant)
}

export function canReviewRecords(membership?: Membership): boolean {
  return (membership?.profile === 'ASSOCIATION_ADMIN' || membership?.profile === 'EVALUATOR_TECH') &&
    hasGrant(membership, 'correction.resolve')
}

export function canViewOwnAffiliations(membership: Membership): boolean {
  return membership.profile === 'OWNER' && ['ranch.read', 'affiliation.request', 'affiliation.request_withdrawal'].some((grant) => hasGrant(membership, grant))
}
