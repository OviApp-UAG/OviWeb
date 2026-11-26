import type { Ranch } from './affiliations'

export const teamProfiles = ['Administrador', 'Técnico evaluador', 'Veterinario institucional'] as const
export type TeamProfile = (typeof teamProfiles)[number]

export type InvitationInput = { phone: string; profile: TeamProfile; ranchIds: string[]; permissions: readonly TeamPermission[] }
export type TeamInvitation = InvitationInput & {
  id: string
  sentAt: string
  expiresAt: string
  status: 'Pendiente' | 'Aceptada' | 'Rechazada' | 'Cancelada' | 'Caducada'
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
export type TeamMember = {
  id: string
  name: string
  profile: TeamProfile
  ranches: Ranch[]
  status?: string
  permissions: readonly TeamPermission[]
}
