import type { Membership, RanchData } from '../../api/types.ts'

export type OwnRanch = RanchData & {
  pais: string; ubicacion_descriptiva: string; official_owner_id?: string;
  direccion?: string | null; latitude?: number | null; longitude?: number | null;
}

export type RanchMember = {
  id: string; version: number; user_id: string; profile: string; status: string; permissions: string[];
  valid_from: string; valid_until: string | null;
}

export type RanchInvitation = {
  id: string; version: number; ranch_id: string; profile: string; status: string; permissions: string[];
  expires_at: string; telefono?: string;
}

export type RanchProfile = { code: string; version: string; permissions: string[]; requires_professional_accreditation: boolean }

export const invitePermissions = {
  OWNER: 'vinculo.invite_co_owner', WORKER: 'vinculo.manage_workers',
  PRIVATE_VETERINARIAN: 'vinculo.manage_vets', ASSOCIATION_VETERINARIAN: 'vinculo.manage_vets',
} as const

export type InviteProfile = keyof typeof invitePermissions

const profileNames: Record<string, string> = {
  OWNER: 'Dueño', WORKER: 'Trabajador', PRIVATE_VET: 'Veterinario privado', ASSOCIATION_VET: 'Veterinario de asociación',
  PRIVATE_VETERINARIAN: 'Veterinario privado', ASSOCIATION_VETERINARIAN: 'Veterinario de asociación',
}

const statusNames: Record<string, string> = {
  ACTIVE: 'Activo', REVOKED: 'Revocado', SUSPENDED: 'Suspendido',
  PENDING: 'Pendiente', ACCEPTED: 'Aceptada', REJECTED: 'Rechazada', CANCELLED: 'Cancelada', EXPIRED: 'Caducada',
}

export const profileName = (profile: string) => profileNames[profile] ?? profile
export const statusName = (status: string) => statusNames[status] ?? status

export function ownerRanches(memberships: readonly Membership[]) {
  const owners = memberships.filter(({ scope_type, profile }) => scope_type === 'RANCH' && profile === 'OWNER')
  return [...new Map(owners.map((link) => [link.scope_id, link])).values()]
}

export function grantCodes(membership: Membership) {
  return Array.isArray(membership.permissions) && membership.permissions.every((code) => typeof code === 'string')
    ? new Set(membership.permissions) : new Set<string>()
}

export function canRevoke(member: RanchMember, officialOwner: string | undefined, viewer: string, grants: ReadonlySet<string>, now = Date.now()) {
  if (member.status !== 'ACTIVE' || member.user_id === viewer || member.user_id === officialOwner ||
    Date.parse(member.valid_from) > now || (member.valid_until && Date.parse(member.valid_until) <= now)) return false
  if (member.profile === 'OWNER') return officialOwner === viewer && grants.has('vinculo.revoke_co_owner')
  if (member.profile === 'WORKER') return grants.has('vinculo.manage_workers')
  return (member.profile === 'PRIVATE_VET' || member.profile === 'ASSOCIATION_VET') && grants.has('vinculo.manage_vets')
}

export function grantCeiling(profile: RanchProfile | undefined, own: ReadonlySet<string>) {
  if (!profile) return []
  const veterinary = profile.code === 'PRIVATE_VETERINARIAN' || profile.code === 'ASSOCIATION_VETERINARIAN'
  return profile.permissions.filter((permission) => veterinary || own.has(permission))
}
