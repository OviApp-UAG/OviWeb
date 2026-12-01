import type { OwnUser } from '../api/types.ts'
import { associationId, fail, json, page, ranchIds, secondaryAssociationId, userIds } from './support.ts'

const startedAt = '2024-11-04T15:00:00Z'
const day = 86_400_000
const expires = () => new Date(Date.now() + 7 * day).toISOString()
const associationNames: Record<string, string> = {
  [associationId]: 'Asociación Ganadera de Ovinocultores de Tlaquepaque',
  [secondaryAssociationId]: 'Asociación Ovina del Valle',
}
const ranchNames: Record<string, string> = {
  [ranchIds[0]]: 'Rancho La Esperanza', [ranchIds[1]]: 'Rancho El Encino',
  [ranchIds[2]]: 'Rancho Los Pinos', [ranchIds[3]]: 'Rancho El Mezquite',
}
const adminPermissions = [
  'ranch.read', 'animal.read', 'birth.read', 'health.read', 'finance.view', 'vinculo.read',
  'vinculo.manage_institutional_members', 'affiliation.resolve', 'affiliation.read_shared',
  'affiliation.read_frozen_archive', 'correction.resolve', 'export.read_allowed',
]
const evaluatorPermissions = ['ranch.read', 'animal.read', 'affiliation.read_shared', 'affiliation.resolve', 'correction.resolve']
const vetPermissions = ['ranch.read', 'animal.read', 'health.read', 'affiliation.read_shared']
const profilePermissions: Record<string, string[]> = {
  ASSOCIATION_ADMIN: adminPermissions, EVALUATOR: evaluatorPermissions, ASSOCIATION_VETERINARIAN: vetPermissions,
}
const profileCatalog = Object.entries(profilePermissions).map(([code, permissions]) => ({
  code, version: '1.1', permissions, requires_professional_accreditation: code === 'ASSOCIATION_VETERINARIAN',
}))
const privacyTypes = ['ACCESS', 'RECTIFICATION', 'CANCELLATION', 'OPPOSITION', 'DISSOCIATION']

type TeamEntry = {
  id: string; association_id: string; version: number; profile: string; status: string; permissions: string[]
  ranch_ids: string[]; ranch_names: Record<string, string>
}
type Member = TeamEntry & { user_id: string; nombre: string; valid_from: string; valid_until: string | null }
type Invitation = TeamEntry & { association_name: string; created_at: string; expires_at: string; phone_hint: string }
type InvitationRecord = { invitation: Invitation; sender: string; phone: string }
type PrivacyRequest = {
  id: string; folio: string; request_type: string; status: 'IN_REVIEW' | 'RESOLVED'; created_at: string
  motivo: string; decision: 'APPROVED' | null; resolution_data: Record<string, unknown>; resolution_motivo: string | null; resolved_at: string | null
}

function assignmentNames(ids: string[]) {
  return Object.fromEntries(ids.map((id) => [id, ranchNames[id] ?? 'Rancho con incorporación pendiente']))
}

function entry(id: string, scope: string, profile: string, ids: string[] = []): TeamEntry {
  return { id, association_id: scope, version: 1, profile, status: 'ACTIVE', permissions: profilePermissions[profile],
    ranch_ids: ids, ranch_names: assignmentNames(ids) }
}

function invite(entryFields: TeamEntry, sender: string, phone: string, status = 'PENDING'): InvitationRecord {
  return { sender, phone, invitation: { ...entryFields, status,
    association_name: associationNames[entryFields.association_id],
    created_at: startedAt, expires_at: expires(), phone_hint: `+52 ******${phone.slice(-4)}`,
  } }
}

function member(id: string, scope: string, userId: string, name: string, profile: string, ids?: string[]): Member {
  return { ...entry(id, scope, profile, ids), user_id: userId, nombre: name, valid_from: startedAt, valid_until: null }
}

export function createPeopleData() {
  const members = [
    member('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', associationId, userIds[0], 'Ana Salgado', 'ASSOCIATION_ADMIN'),
    member('cccccccc-cccc-4ccc-8ccc-ccccccccccc2', associationId, userIds[1], 'Luis Herrera', 'ASSOCIATION_ADMIN'),
    member('cccccccc-cccc-4ccc-8ccc-ccccccccccc3', associationId, 'demo-evaluator', 'María López', 'EVALUATOR', [ranchIds[0], ranchIds[1]]),
    member('cccccccc-cccc-4ccc-8ccc-ccccccccccc4', associationId, 'demo-vet', 'Elena Torres', 'ASSOCIATION_VETERINARIAN', [ranchIds[2]]),
    member('cccccccc-cccc-4ccc-8ccc-ccccccccccc5', secondaryAssociationId, userIds[0], 'Ana Salgado', 'ASSOCIATION_ADMIN'),
    member('cccccccc-cccc-4ccc-8ccc-ccccccccccc6', secondaryAssociationId, 'demo-valley', 'Diego Bautista', 'EVALUATOR', [ranchIds[3]]),
  ]
  const invitations = [
    invite(entry('dddddddd-dddd-4ddd-8ddd-ddddddddddd1', secondaryAssociationId, 'EVALUATOR', [ranchIds[3]]), userIds[0], '+523300000000'),
    invite(entry('dddddddd-dddd-4ddd-8ddd-ddddddddddd2', associationId, 'ASSOCIATION_VETERINARIAN', [ranchIds[0]]), userIds[1], '+523300000123'),
    invite(entry('dddddddd-dddd-4ddd-8ddd-ddddddddddd3', associationId, 'EVALUATOR', [ranchIds[1]]), userIds[1], '+520000000000', 'ACCEPTED'),
  ]
  const privacy = new Map<string, PrivacyRequest[]>()
  const privacyOperations = new Map<string, PrivacyRequest>()
  const accounts = new Map<string, OwnUser>()
  let nextFolio = 3

  return (url: URL, method: string, body: Record<string, unknown>, user: OwnUser): Response | undefined => {
    accounts.set(user.id, user)
    const parts = url.pathname.replace(/^\/api\/v1(?=\/)/, '').split('/').filter(Boolean)
    const [collection, scope, resource, recordId, action] = parts
    if (collection === 'permission-profiles' && method === 'GET') return json(profileCatalog)
    if (collection === 'privacy-requests') {
      if (url.searchParams.get('scope') !== 'own') return fail(404, 'Solo están disponibles tus solicitudes de privacidad.')
      let records = privacy.get(user.id)
      if (!records) {
        records = [{
          id: crypto.randomUUID(), folio: user.id === userIds[0] ? 'PRIV-0001' : 'PRIV-0002', request_type: 'ACCESS', status: 'RESOLVED',
          created_at: startedAt, motivo: 'Quiero consultar los datos registrados en mi cuenta.',
          decision: 'APPROVED', resolved_at: '2024-11-06T16:00:00Z', resolution_motivo: 'La solicitud se aprobó para los datos de la cuenta.',
          resolution_data: { treatment: 'ACCESS_ACCOUNT', fields: ['nombre', 'email', 'phone'], account: {
            status: 'ACTIVE', nombre: user.nombre, email: user.email, phone: user.telefono,
            phone_verified: user.phone_verified, email_verified: user.email_verified,
          } },
        }]
        privacy.set(user.id, records)
      }
      if (method === 'GET') {
        if (!scope) return page(records, url)
        const selected = records.find(({ id }) => id === scope)
        return selected ? json(selected) : fail(404, 'No se encontró la solicitud de privacidad.')
      }
      if (method === 'POST' && !scope) {
        const reason = typeof body.motivo === 'string' ? body.motivo.trim() : ''
        if (typeof body.request_type !== 'string' || !privacyTypes.includes(body.request_type) || reason.length < 10 || reason.length > 1000) {
          return fail(400, 'Elige un tipo de solicitud y escribe un motivo de 10 a 1000 caracteres.')
        }
        const key = typeof body.operation_id === 'string' ? `${user.id}:${body.operation_id}` : ''
        if (key && privacyOperations.has(key)) return json(privacyOperations.get(key), 201)
        const request: PrivacyRequest = {
          id: crypto.randomUUID(), folio: `PRIV-${String(nextFolio++).padStart(4, '0')}`, request_type: body.request_type,
          status: 'IN_REVIEW', created_at: new Date().toISOString(), motivo: reason,
          decision: null, resolved_at: null, resolution_motivo: null, resolution_data: {},
        }
        records.unshift(request)
        if (key) privacyOperations.set(key, request)
        return json(request, 201)
      }
    }
    if (collection === 'invitations') {
      const received = invitations.filter(({ phone }) => phone === user.telefono)
      if (method === 'GET' && !scope) return page(received.map(({ invitation }) => invitation), url)
      if (method === 'POST' && (resource === 'accept' || resource === 'reject')) {
        const row = received.find(({ invitation }) => invitation.id === scope)?.invitation
        if (!row) return fail(404, 'No se encontró la invitación.')
        if (row.status !== 'PENDING' || row.version !== body.base_version || Date.parse(row.expires_at) < Date.now()) {
          return fail(409, 'Actualiza la lista para revisar el estado de la invitación.')
        }
        row.status = resource === 'accept' ? 'ACCEPTED' : 'REJECTED'
        row.version++
        if (resource === 'accept' && !user.memberships.some(({ scope_id }) => scope_id === row.association_id)) {
          const added = member(crypto.randomUUID(), row.association_id, user.id, user.nombre, row.profile, row.ranch_ids)
          added.permissions = row.permissions
          members.push(added)
          user.memberships.push({
            id: added.id, scope_type: 'ASSOCIATION', scope_id: row.association_id, scope_name: row.association_name,
            profile: row.profile === 'EVALUATOR' ? 'EVALUATOR_TECH' : row.profile,
            permissions: row.permissions, principal: false,
          })
        }
        return json(row)
      }
    }
    if (collection !== 'associations' || !['members', 'member-invitations'].includes(resource)) return
    const membership = user.memberships.find(({ scope_id, scope_type }) => scope_id === scope && scope_type === 'ASSOCIATION')
    const requiredGrant = resource === 'members' && method === 'GET' ? 'vinculo.read' : 'vinculo.manage_institutional_members'
    if (membership?.profile !== 'ASSOCIATION_ADMIN' || !membership.permissions.includes(requiredGrant)) {
      return fail(403, 'Tu cuenta no tiene permiso para gestionar este equipo.')
    }
    const scopedMembers = members.filter(({ association_id }) => association_id === scope)
    const sent = invitations.filter(({ invitation, sender }) => invitation.association_id === scope && sender === user.id)
    if (method === 'GET') {
      if (resource === 'member-invitations') return page(sent.map(({ invitation }) => invitation), url)
      return page(scopedMembers.map((row) => ({ ...row, nombre: accounts.get(row.user_id)?.nombre ?? row.nombre })), url)
    }
    if (resource === 'member-invitations' && method === 'POST' && !recordId) {
      const phone = typeof body.telefono === 'string' ? body.telefono.trim() : ''
      const profile = typeof body.profile === 'string' && Object.hasOwn(profilePermissions, body.profile) ? body.profile : ''
      if (!/^\+[1-9]\d{7,14}$/.test(phone) || !profile) return fail(400, 'Revisa el teléfono internacional y el perfil.')
      if (sent.some(({ invitation, phone: target }) => target === phone && invitation.status === 'PENDING')) {
        return fail(409, 'Ya existe una invitación pendiente para ese teléfono.')
      }
      const ids = Array.isArray(body.ranch_ids) ? body.ranch_ids.filter((item): item is string => typeof item === 'string') : []
      const record = invite(entry(crypto.randomUUID(), scope, profile, profile === 'ASSOCIATION_ADMIN' ? [] : [...new Set(ids)]), user.id, phone)
      record.invitation.permissions = record.invitation.permissions.filter((permission) => membership.permissions.includes(permission))
      record.invitation.created_at = new Date().toISOString()
      invitations.unshift(record)
      return json(record.invitation, 201)
    }
    if (resource === 'member-invitations' && method === 'POST' && (action === 'resend' || action === 'cancel')) {
      const row = sent.find(({ invitation }) => invitation.id === recordId)?.invitation
      if (!row) return fail(404, 'No se encontró la invitación enviada.')
      if (row.version !== body.base_version || !['PENDING', 'EXPIRED'].includes(row.status)) {
        return fail(409, 'Actualiza la lista antes de modificar esta invitación.')
      }
      row.version++
      row.status = action === 'cancel' ? 'CANCELLED' : 'PENDING'
      if (action === 'resend') row.expires_at = expires()
      return json(row)
    }
    if (resource === 'members' && ((method === 'PATCH' && action === 'assignments') || (method === 'POST' && action === 'revoke'))) {
      const row = scopedMembers.find(({ id }) => id === recordId)
      if (!row) return fail(404, 'No se encontró el integrante de la asociación.')
      if (row.version !== body.base_version || row.status !== 'ACTIVE') return fail(409, 'Actualiza el equipo antes de modificar este acceso.')
      if (row.user_id === userIds[0] || row.user_id === userIds[1]) return fail(400, 'El acceso de las cuentas principales se conserva.')
      row.version++
      if (action === 'revoke') {
        row.status = 'REVOKED'
        row.valid_until = new Date().toISOString()
      } else {
        row.ranch_ids = Array.isArray(body.ranch_ids) ? [...new Set(body.ranch_ids.filter((item): item is string => typeof item === 'string'))] : []
        row.ranch_names = assignmentNames(row.ranch_ids)
      }
      return json(row)
    }
  }
}
