import { createAffiliationCases, demoAffiliatedRanches, demoReviewers, demoUser, formatDate, getRanchDirectory, sharedAnimals } from './affiliations'
import type { AffiliationDecision, Animal, Ranch } from './affiliations'
import { getSummaryPeriod } from './period'
import { applyInvitationAction, createDemoInvitations, getDemoTeam, getRequestReviewers, teamPermissionLabels, updateMemberAccess } from './team'
import type { InvitationAction, MemberAccess, TeamAccess } from './team'
import type { PendingRequest, RecentActivity, SummaryData } from './types'
import type { HistoryActor, InstitutionalMovement } from './history'

const requestTypes = {
  birth: { id: 'birth', name: 'Corrección de nacimiento', pluralName: 'Correcciones de nacimiento' },
  late: { id: 'late', name: 'Alta extemporánea', pluralName: 'Altas extemporáneas' },
  tag: { id: 'tag', name: 'Rectificación de arete', pluralName: 'Rectificaciones de arete' },
}

type Field = 'birthWeight' | 'birthType' | 'tag' | 'bornAt'
const fields: Record<Field, string> = {
  birthWeight: 'Peso al nacimiento', birthType: 'Tipo de parto', tag: 'Arete', bornAt: 'Fecha de nacimiento',
}

export type DemoAction =
  | { type: 'assign'; reviewerId: string }
  | { type: 'attend' }
  | { type: 'approve' | 'reject'; reason: string }

export type DemoRequest = PendingRequest & {
  submittedBy: string
  original: string
  proposed: string
  evidence: string
  record: { field: string; animal: string; mother?: string; birthDate?: string; reason: string }
  change: { field: Field; value: string }
  assignedAt?: string
  assignedBy?: HistoryActor
  resolution?: { result: 'Aprobada' | 'Rechazada' | 'Cancelada'; reason: string; occurredAt: string; by: string }
}

type DemoState = ReturnType<typeof createDemo>

function daysBefore(date: Date, days: number) {
  const copy = new Date(date)
  copy.setUTCDate(copy.getUTCDate() - days)
  return copy.toISOString()
}

export function createDemo(now = new Date()) {
  const period = getSummaryPeriod(now)
  const previousCutoff = new Date(`${period}-01T18:00:00Z`)
  previousCutoff.setUTCDate(0)
  const monthStart = new Date(`${period}-01T06:00:00Z`).toISOString()
  const previousPeriod = getSummaryPeriod(previousCutoff)
  const [esperanza, encino] = [demoAffiliatedRanches.esperanza, demoAffiliatedRanches.encino]
  const diego = demoReviewers[1]

  function makeRequest({ number, title, ranch, animal, type, field, value, age, responsible, attended, outcome, previous }: {
    number: number; title: string; ranch: typeof esperanza | typeof encino; animal: Animal
    type: keyof typeof requestTypes; field: Field; value: string; age: number
    responsible?: typeof demoUser; attended?: boolean; outcome?: NonNullable<DemoRequest['resolution']>['result']; previous?: boolean
  }): DemoRequest {
    const cutoff = previous ? previousCutoff : now
    const received = daysBefore(cutoff, age)
    const receivedAt = previous || received >= monthStart ? received : monthStart
    const reference = `SOL-${getSummaryPeriod(new Date(receivedAt)).replace('-', '')}-${String(number).padStart(2, '0')}`
    const formatField = (entry?: string) => entry ? (field === 'bornAt' ? formatDate(entry) : entry) : 'Sin registro'
    return {
      id: reference, reference, title, ranch, type: requestTypes[type], responsible, receivedAt,
      submittedBy: ranch.owner, assignedAt: responsible ? receivedAt : undefined, assignedBy: responsible ? demoUser : undefined,
      firstAttendedAt: attended ? cutoff.toISOString() : undefined,
      firstAttentionOverdue: !outcome && !attended && Date.parse(cutoff.toISOString()) - Date.parse(receivedAt) >= 7 * 86400000,
      original: formatField(animal[field]), proposed: formatField(value),
      evidence: `${field === 'tag' ? 'Lectura de arete' : 'Bitácora de nacimiento'} · ${animal.id}`,
      record: { field: fields[field], animal: animal.id, mother: animal.mother, birthDate: animal.bornAt, reason: `Actualizar el registro de ${animal.id} según la evidencia adjunta.` },
      change: { field, value },
      resolution: outcome ? {
        result: outcome, occurredAt: cutoff.toISOString(),
        by: outcome === 'Cancelada' ? ranch.owner : responsible?.name ?? demoUser.name,
        reason: outcome === 'Aprobada' ? 'La evidencia respalda el cambio.' : outcome === 'Rechazada' ? 'La evidencia no respalda el cambio.' : 'La persona solicitante retiró el trámite.',
      } : undefined,
    }
  }

  const [adult, male, katahdin, female] = sharedAnimals.esperanza
  const [, young, ram, lamb] = sharedAnimals.encino
  const requests = [
    makeRequest({ number: 1, title: 'Corregir peso al nacer', ranch: esperanza, animal: male, type: 'birth', field: 'birthWeight', value: '3.60 kg', age: 10 }),
    makeRequest({ number: 2, title: 'Registrar nacimiento de la oveja LE-0194', ranch: esperanza, animal: katahdin, type: 'late', field: 'bornAt', value: '2024-04-10', age: 8, responsible: demoUser }),
    makeRequest({ number: 3, title: 'Rectificar arete del semental', ranch: encino, animal: ram, type: 'tag', field: 'tag', value: '048', age: 7, responsible: diego }),
    makeRequest({ number: 4, title: 'Corregir tipo de parto', ranch: esperanza, animal: female, type: 'birth', field: 'birthType', value: 'Doble', age: 6, responsible: demoUser, attended: true }),
    makeRequest({ number: 5, title: 'Corregir peso al nacer de la cría EE-0042', ranch: encino, animal: young, type: 'birth', field: 'birthWeight', value: '3.55 kg', age: 5 }),
    makeRequest({ number: 6, title: 'Corregir fecha de nacimiento de la cordera EE-0102', ranch: encino, animal: lamb, type: 'birth', field: 'bornAt', value: '2026-06-01', age: 3, responsible: demoUser }),
    makeRequest({ number: 7, title: 'Rectificar arete de la cordera', ranch: esperanza, animal: female, type: 'tag', field: 'tag', value: '033', age: 2 }),
    makeRequest({ number: 8, title: 'Corregir tipo de parto de la cordera EE-0102', ranch: encino, animal: lamb, type: 'birth', field: 'birthType', value: 'Doble', age: 1, responsible: diego }),
    makeRequest({ number: 9, title: 'Completar peso al nacer de la oveja LE-0251', ranch: esperanza, animal: adult, type: 'birth', field: 'birthWeight', value: '3.10 kg', age: 12, responsible: demoUser, attended: true, outcome: 'Aprobada' }),
    makeRequest({ number: 10, title: 'Revisar fecha de nacimiento del semental', ranch: encino, animal: ram, type: 'birth', field: 'bornAt', value: '2024-02-21', age: 9, responsible: diego, attended: true, outcome: 'Rechazada' }),
    makeRequest({ number: 11, title: 'Actualizar peso al nacer de la cordera EE-0102', ranch: encino, animal: lamb, type: 'birth', field: 'birthWeight', value: '3.00 kg', age: 9, outcome: 'Cancelada' }),
    makeRequest({ number: 1, title: 'Revisar fecha de nacimiento de la oveja LE-0251', ranch: esperanza, animal: adult, type: 'birth', field: 'bornAt', value: '2022-03-18', age: 12, previous: true, responsible: demoUser, attended: true, outcome: 'Rechazada' }),
  ]
  return {
    period, previousPeriod, requests,
    affiliations: createAffiliationCases(now),
    invitations: createDemoInvitations(now),
    teamAccess: {} as TeamAccess,
    teamHistory: [] as InstitutionalMovement[],
    affiliationDecisions: {} as Record<string, AffiliationDecision>,
  }
}

export function applyDemoInvitation(state: DemoState, action: InvitationAction, ranches: readonly Ranch[], now = new Date()): DemoState {
  const invitations = applyInvitationAction(state.invitations, action, ranches, now)
  const invitation = action.type === 'cancel' ? invitations.find(({ id }) => id === action.id) : invitations[0]
  if (!invitation) return state
  const labels = { create: 'Invitación creada', resend: 'Invitación reenviada', cancel: 'Invitación cancelada' }
  const movement: InstitutionalMovement = {
    id: crypto.randomUUID(), occurredAt: now.toISOString(), actor: demoUser, action: labels[action.type],
    reference: 'Invitaciones del equipo', ranches: ranches.filter(({ id }) => invitation.ranchIds.includes(id)),
    description: invitation.profile,
  }
  return { ...state, invitations, teamHistory: [...state.teamHistory, movement] }
}

export function applyDemoMemberAccess(state: DemoState, id: string, grant: MemberAccess, ranches: readonly Ranch[], now = new Date()): DemoState {
  const teamAccess = updateMemberAccess(state.teamAccess, id, grant, ranches)
  const before = getDemoTeam(ranches, state.teamAccess).find((person) => person.id === id)
  const after = getDemoTeam(ranches, teamAccess).find((person) => person.id === id)
  if (!before || !after) return state

  const permissions = (member: typeof before) => member.permissions.map((permission) => teamPermissionLabels[permission]).join(', ') || 'Sin permisos'
  const scope = (member: typeof before) => member.ranches.map(({ name }) => name).join(', ') || 'Sin ranchos asignados'
  const changes = [
    { field: 'Permisos', before: permissions(before), after: permissions(after) },
    { field: 'Ranchos asignados', before: scope(before), after: scope(after) },
  ].filter((change) => change.before !== change.after)
  if (!changes.length) return state

  const movement: InstitutionalMovement = {
    id: crypto.randomUUID(), occurredAt: now.toISOString(), actor: demoUser, action: 'Acceso de integrante actualizado',
    reference: 'Equipo de la asociación', description: after.name, reason: teamAccess[id].reason, changes,
    ranches: ranches.filter(({ id: ranchId }) => [...before.ranches, ...after.ranches].some(({ id }) => id === ranchId)),
  }
  return { ...state, teamAccess, teamHistory: [...state.teamHistory, movement] }
}

export function getDemoWithdrawals(state: DemoState) {
  return state.affiliations.withdrawals.map((item) => ({
    ...item,
    followUps: state.requests.filter((request) => request.ranch.id === item.ranch.id &&
      (state.affiliationDecisions[item.id] ? Boolean(state.affiliationDecisions[item.id].followUps[request.id]) : !request.resolution))
      .map((request) => ({
        id: request.id, reference: request.reference, title: request.title,
        status: request.firstAttentionOverdue ? 'Primera atención vencida'
          : request.firstAttendedAt ? 'En revisión' : request.responsible ? 'Asignada' : 'Sin asignar',
      })),
  }))
}

export function applyAffiliationDecision(state: DemoState, id: string, decision: AffiliationDecision): DemoState {
  if (state.affiliationDecisions[id]) return state
  const withdrawal = decision.result === 'Baja confirmada'
  const item = (withdrawal ? state.affiliations.withdrawals : state.affiliations.applications).find((entry) => entry.id === id)
  if (!item) return state
  const pending = withdrawal ? state.requests.filter((request) => request.ranch.id === item.ranch.id && !request.resolution) : []
  if (pending.some((request) => !decision.followUps[request.id])) return state
  const ids = new Set(pending.map((request) => request.id))
  return {
    ...state,
    affiliationDecisions: { ...state.affiliationDecisions, [id]: decision },
    requests: state.requests.map((request) => ids.has(request.id) ? {
      ...request, firstAttentionOverdue: false,
      resolution: {
        result: 'Cancelada', by: item.reviewer, occurredAt: decision.at,
        reason: decision.followUps[request.id] === 'Cerrar' ? 'Cerrada por baja de afiliación.' : 'Remitida al rancho por baja de afiliación.',
      },
    } : request),
  }
}

export function getSharedAnimals(state: DemoState, ranchId: string): Animal[] {
  const animals: Readonly<Record<string, readonly Animal[]>> = sharedAnimals
  return (animals[ranchId] ?? []).map((animal) => {
    const approved = state.requests.flatMap((request) => (
      request.ranch.id === ranchId && request.record.animal === animal.id && request.resolution?.result === 'Aprobada'
        ? [{ change: request.change, at: request.resolution.occurredAt }] : []
    )).sort((first, second) => first.at.localeCompare(second.at))
    return approved.reduce((current, { change }) => ({ ...current, [change.field]: change.value }), animal)
  })
}

export function getInstitutionalHistory(state: DemoState): InstitutionalMovement[] {
  const movements = [...state.teamHistory]
  for (const request of state.requests) {
    const add = (id: string, occurredAt: string, action: string, actor: HistoryActor, description: string, reason?: string) => {
      movements.push({
        id: `${request.id}-${id}`, occurredAt, action, actor, description, reason,
        ranches: [request.ranch], reference: request.reference, requestId: request.id,
      })
    }
    add('received', request.receivedAt, 'Solicitud recibida', { name: request.submittedBy }, request.title)
    if (request.assignedAt && request.assignedBy && request.responsible) {
      add('assigned', request.assignedAt, 'Asignación de responsable', request.assignedBy, `Solicitud asignada a ${request.responsible.name}.`)
    }
    if (request.firstAttendedAt && request.responsible) {
      add('attended', request.firstAttendedAt, 'Primera atención registrada', request.responsible, request.title)
    }
    if (request.resolution) {
      const { by, occurredAt, result, reason } = request.resolution
      add('resolved', occurredAt, `Solicitud ${result.toLowerCase()}`, demoReviewers.find(({ name }) => name === by) ?? { name: by }, request.title, reason)
    }
  }
  for (const item of [...state.affiliations.applications, ...state.affiliations.withdrawals]) {
    const context = { ranches: [item.ranch], reference: item.id }
    for (const event of item.history) {
      movements.push({ ...context, id: `${item.id}-${event.at}`, occurredAt: event.at, action: event.action, actor: event.actor, description: event.text })
    }
    const decision = state.affiliationDecisions[item.id]
    if (decision) movements.push({
      ...context, id: item.id, occurredAt: decision.at, actor: demoReviewers.find(({ name }) => name === item.reviewer) ?? { name: item.reviewer },
      action: decision.result === 'Aceptada' ? 'Afiliación activada' :
        decision.result === 'Rechazada' ? 'Incorporación rechazada' : 'Baja de afiliación confirmada',
      description: `Resolución de la solicitud de ${item.deadline ? 'baja' : 'incorporación'}.`, reason: decision.reason,
    })
  }
  return movements
}

export function toSummaryData(state: DemoState, history = getInstitutionalHistory(state)): Record<string, SummaryData> {
  const ranches = getRanchDirectory(state.affiliations.applications, state.affiliationDecisions)
  const currentActiveCount = ranches.filter((ranch) => ranch.status === 'Activa').length
  const historicalActiveCount = Object.values(demoAffiliatedRanches).filter((ranch) =>
    ranch.status === 'Activa' && ranch.affiliationDate.slice(0, 7) <= state.previousPeriod).length
  const activity: RecentActivity[] = history.map(({ id, occurredAt, action, description, ranches, requestId }) => ({
    id, occurredAt, description: requestId && action === 'Asignación de responsable' ? description : action,
    context: ranches.map(({ name }) => name).join(', ') || undefined, requestId,
  }))
  return Object.fromEntries([state.period, state.previousPeriod].map((period) => [
    period, {
      activeRanchCount: period === state.period ? currentActiveCount : historicalActiveCount, currentUserId: demoUser.id,
      pendingRequests: state.requests.filter((request) => !request.resolution && getSummaryPeriod(new Date(request.receivedAt)) === period),
      recentActivity: activity.filter((event) => getSummaryPeriod(new Date(event.occurredAt)) === period),
    },
  ]))
}

export function applyDemoAction(state: DemoState, id: string, action: DemoAction, now = new Date()): DemoState {
  const request = state.requests.find((item) => item.id === id)
  if (!request || request.resolution) return state

  const occurredAt = now.toISOString()
  let updated: DemoRequest

  switch (action.type) {
    case 'assign': {
      const ranches = getRanchDirectory(state.affiliations.applications, state.affiliationDecisions)
      const reviewer = getRequestReviewers(ranches, state.teamAccess, request.ranch.id).find(({ id }) => id === action.reviewerId)
      const responsible = reviewer && { id: reviewer.id, name: reviewer.name }
      if (request.responsible || !responsible) return state
      updated = { ...request, responsible, assignedAt: occurredAt, assignedBy: demoUser }
      break
    }
    case 'attend':
      if (request.responsible?.id !== demoUser.id || request.firstAttendedAt) return state
      updated = { ...request, firstAttendedAt: occurredAt, firstAttentionOverdue: false }
      break
    case 'approve':
    case 'reject': {
      const reason = action.reason.trim()
      if (request.responsible?.id !== demoUser.id || !request.firstAttendedAt || !reason) return state
      const result = action.type === 'approve' ? 'Aprobada' : 'Rechazada'
      updated = { ...request, resolution: { result, reason, occurredAt, by: demoUser.name } }
      break
    }
  }
  return { ...state, requests: state.requests.map((item) => item.id === id ? updated : item) }
}
