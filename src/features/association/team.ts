import { demoReviewers, demoUser } from './affiliations'
import type { Ranch } from './affiliations'

export const teamProfiles = ['Administrador', 'Técnico evaluador', 'Veterinario institucional'] as const
export type TeamProfile = (typeof teamProfiles)[number]

export type InvitationInput = { phone: string; profile: TeamProfile; ranchIds: string[]; permissions: readonly TeamPermission[] }
export type TeamInvitation = InvitationInput & {
  id: string
  sentAt: string
  expiresAt: string
  status: 'Pendiente' | 'Aceptada' | 'Rechazada' | 'Cancelada'
}
export type InvitationAction = { type: 'create'; input: InvitationInput } | { type: 'cancel' | 'resend'; id: string }

export const teamPermissionLabels = {
  viewRecords: 'Consultar expedientes compartidos',
  reviewRequests: 'Revisar solicitudes institucionales',
  reviewAffiliations: 'Revisar afiliaciones',
  manageTeam: 'Gestionar integrantes y asignaciones',
  veterinary: 'Ejercer funciones veterinarias autorizadas por el dueño',
} as const

export type TeamPermission = keyof typeof teamPermissionLabels

export const teamProfilePermissions = {
  Administrador: ['viewRecords', 'reviewRequests', 'reviewAffiliations', 'manageTeam'],
  'Técnico evaluador': ['viewRecords', 'reviewRequests', 'reviewAffiliations'],
  'Veterinario institucional': ['veterinary'],
} as const satisfies Record<TeamProfile, readonly TeamPermission[]>

export type MemberAccess = { ranchIds: string[]; permissions: readonly TeamPermission[]; reason: string }
export type TeamAccess = Readonly<Record<string, MemberAccess>>
export type TeamMember = {
  id: string
  name: string
  profile: TeamProfile
  ranches: Ranch[]
  permissions: readonly TeamPermission[]
}

const invitationLifetime = 7 * 24 * 60 * 60 * 1000

function validatePermissions(profile: TeamProfile, permissions: readonly TeamPermission[]) {
  const allowed: readonly TeamPermission[] = teamProfilePermissions[profile]
  if (!allowed || permissions.some((permission) => !allowed.includes(permission))) {
    throw new Error('Solo puedes conceder permisos incluidos en el perfil.')
  }
  return allowed.filter((permission) => permissions.includes(permission))
}

export function getDemoTeam(ranches: readonly Ranch[], access: TeamAccess = {}): TeamMember[] {
  const active = ranches.filter((ranch) => ranch.status === 'Activa')
  return demoReviewers.map((person) => {
    const admin = person.id === demoUser.id
    const granted = access[person.id]
    const profile: TeamProfile = admin ? 'Administrador' : 'Técnico evaluador'
    const allowed: readonly TeamPermission[] = teamProfilePermissions[profile]
    return {
      ...person,
      profile,
      ranches: admin ? active : active.filter((ranch) => granted ? granted.ranchIds.includes(ranch.id) : ranch.technician === person.name),
      permissions: granted ? allowed.filter((permission) => granted.permissions.includes(permission)) : allowed,
    }
  })
}

export function updateMemberAccess(access: TeamAccess, memberId: string, grant: MemberAccess, ranches: readonly Ranch[]): TeamAccess {
  const member = getDemoTeam(ranches, access).find(({ id }) => id === memberId)
  if (!member || member.profile !== 'Técnico evaluador') throw new Error('El perfil actual no admite cambios de alcance en la demo.')
  const eligible = ranches.filter(({ status }) => status === 'Activa')
  if (grant.ranchIds.some((id) => !eligible.some((ranch) => ranch.id === id))) {
    throw new Error('Solo puedes asignar ranchos con afiliación activa.')
  }
  const reason = grant.reason.trim()
  if (reason.length < 10 || reason.length > 1000) {
    throw new Error('Escribe un motivo de entre 10 y 1,000 caracteres.')
  }
  const permissions = validatePermissions(member.profile, grant.permissions)
  return { ...access, [memberId]: { ranchIds: [...new Set(grant.ranchIds)], permissions, reason } }
}

export function getRequestReviewers(ranches: readonly Ranch[], access: TeamAccess, ranchId: string) {
  return getDemoTeam(ranches, access).filter((member) => member.permissions.includes('reviewRequests') &&
    member.ranches.some(({ id }) => id === ranchId))
}

export function getInvitationStatus(invitation: TeamInvitation, now = Date.now()) {
  return invitation.status === 'Pendiente' && Date.parse(invitation.expiresAt) <= now ? 'Caducada' : invitation.status
}

function newInvitation(input: InvitationInput, now: Date, id: string = crypto.randomUUID()): TeamInvitation {
  return {
    ...input, id, status: 'Pendiente',
    sentAt: now.toISOString(), expiresAt: new Date(now.getTime() + invitationLifetime).toISOString(),
  }
}

export function createDemoInvitations(now: Date): TeamInvitation[] {
  return [
    newInvitation({ phone: '+525500000101', profile: 'Veterinario institucional', ranchIds: [], permissions: teamProfilePermissions['Veterinario institucional'] }, new Date(now.getTime() - 86400000), 'demo-team-pending'),
    newInvitation({ phone: '+525500000102', profile: 'Técnico evaluador', ranchIds: ['encino'], permissions: ['viewRecords', 'reviewRequests'] }, new Date(now.getTime() - 9 * 86400000), 'demo-team-expired'),
  ]
}

export function applyInvitationAction(invitations: TeamInvitation[], action: InvitationAction, ranches: readonly Ranch[], now = new Date()): TeamInvitation[] {
  if (action.type === 'cancel') {
    const invitation = invitations.find((item) => item.id === action.id)
    if (!invitation || getInvitationStatus(invitation, now.getTime()) !== 'Pendiente') {
      throw new Error('Solo se pueden cancelar invitaciones pendientes.')
    }
    return invitations.map((item) => item.id === action.id ? { ...item, status: 'Cancelada' } : item)
  }

  const original = action.type === 'resend' ? invitations.find((item) => item.id === action.id) : undefined
  if (action.type === 'resend' && (!original || getInvitationStatus(original, now.getTime()) !== 'Caducada')) {
    throw new Error('La invitación ya no se puede reenviar.')
  }

  const input = action.type === 'create' ? action.input : original
  if (!input) throw new Error('La invitación ya no está disponible.')
  if (!/^\+52[1-9]\d{9}$/.test(input.phone)) throw new Error('Ingresa un teléfono mexicano de 10 dígitos.')
  if (invitations.some((item) => item.phone === input.phone && (getInvitationStatus(item, now.getTime()) === 'Pendiente' || item.status === 'Aceptada'))) {
    throw new Error('Ya hay una invitación pendiente o aceptada para este teléfono.')
  }
  const ranchIds = input.profile === 'Técnico evaluador' ? [...new Set(input.ranchIds)] : []
  const permissions = validatePermissions(input.profile, input.permissions)
  if (input.profile === 'Técnico evaluador' && (!ranchIds.length || ranchIds.some((id) => !ranches.some((ranch) => ranch.id === id && ranch.status === 'Activa')))) {
    throw new Error('Selecciona al menos un rancho con afiliación activa.')
  }
  const updated = newInvitation({ phone: input.phone, profile: input.profile, ranchIds, permissions }, now, original?.id)
  return [updated, ...invitations.filter(({ id }) => id !== updated.id)]
}
