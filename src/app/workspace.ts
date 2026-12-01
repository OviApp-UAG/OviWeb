import type { Membership } from '../api/types'

export type Workspace = 'producer' | 'association'

export function hasGrant(membership: Membership | undefined, grant: string): boolean {
  return Array.isArray(membership?.permissions) && membership.permissions.includes(grant)
}

export function canReviewRecords(membership?: Membership): boolean {
  return (membership?.profile === 'ASSOCIATION_ADMIN' || membership?.profile === 'EVALUATOR_TECH') &&
    hasGrant(membership, 'correction.resolve')
}

export function canReviewRanchCaptures(membership: Membership): boolean {
  return membership.profile === 'OWNER' && (hasGrant(membership, 'animal.edit_direct') || hasGrant(membership, 'finance.authorize'))
}

export function canViewOwnAffiliations(membership: Membership): boolean {
  return membership.profile === 'OWNER' && ['ranch.read', 'affiliation.request', 'affiliation.request_withdrawal'].some((grant) => hasGrant(membership, grant))
}

export function reportEntry(workspace: Workspace, memberships: readonly Membership[]): string | undefined {
  if (workspace === 'association') {
    const canRead = memberships.some((membership) => hasGrant(membership, 'affiliation.read_shared') &&
      (hasGrant(membership, 'animal.read') || hasGrant(membership, 'finance.view')))
    const canExport = memberships.some((membership) => hasGrant(membership, 'affiliation.read_shared') && hasGrant(membership, 'export.read_allowed'))
    return canRead ? '#datos?espacio=asociacion' : canExport ? '#datos/exportaciones?espacio=asociacion' : undefined
  }
  const owners = memberships.filter((membership) => membership.profile === 'OWNER')
  if (owners.some((owner) => ['animal.read', 'finance.view', 'finance.capture', 'finance.close'].some((grant) => hasGrant(owner, grant)))) return '#datos?espacio=rancho'
  if (owners.some((owner) => hasGrant(owner, 'export.read_allowed'))) return '#datos/exportaciones?espacio=rancho'
  if (memberships.some((membership) => hasGrant(membership, 'nutrition.read'))) return '#datos/nutricion'
  if (memberships.some((membership) => hasGrant(membership, 'data.import'))) return '#datos/importaciones'
  return undefined
}

export function routeWorkspace(hash: string): Workspace | undefined {
  const [path, query] = hash.split('?')
  if (path === '#datos' || path === '#datos/exportaciones') {
    const scope = new URLSearchParams(query).get('espacio')
    if (scope === 'asociacion') return 'association'
    if (scope === 'rancho') return 'producer'
  }
  if (['#mi-rancho', '#ranchos-propios', '#afiliaciones/propias', '#datos/inventario', '#datos/importaciones',
    '#datos/nutricion', '#solicitudes/sincronizacion'].includes(path)) return 'producer'
  if (path === '#resumen' || path === '#historial' || path.startsWith('#equipo') || path.startsWith('#solicitudes') ||
    path.startsWith('#ranchos-afiliados') || path.startsWith('#afiliaciones')) return 'association'
  return undefined
}

export function portalWorkspace(hash: string, preferred: Workspace | undefined, hasRanches: boolean, hasAssociation: boolean): Workspace {
  return routeWorkspace(hash) ?? preferred ?? (hasRanches || !hasAssociation ? 'producer' : 'association')
}
