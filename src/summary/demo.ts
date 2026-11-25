import { getSummaryPeriod } from './period'
import type { PendingRequest, RecentActivity, SummaryData } from './types'

export const demoUser = { id: 'ana', name: 'Ana Robles' }
const reviewer = { id: 'diego', name: 'Diego Vargas' }
const storageKey = 'oviweb.summary-demo.v1'

const ranches = [
  { id: 'encinos', name: 'Los Encinos' },
  { id: 'mezquite', name: 'El Mezquite' },
  { id: 'loma', name: 'La Loma' },
  { id: 'palmas', name: 'Las Palmas' },
]

const types = {
  birth: { id: 'birth', name: 'Corrección de nacimiento', pluralName: 'Correcciones de nacimiento' },
  late: { id: 'late', name: 'Alta extemporánea', pluralName: 'Altas extemporáneas' },
  tag: { id: 'tag', name: 'Rectificación de arete', pluralName: 'Rectificaciones de arete' },
}

export type DemoAction = 'claim' | 'attend' | 'approve' | 'reject'

export type DemoRequest = PendingRequest & {
  period: string
  submittedBy: string
  original: string
  proposed: string
  evidence: string
  resolution?: { result: 'Aprobada' | 'Rechazada'; reason: string }
}

type DemoState = {
  period: string
  ranchCounts: Record<string, number>
  requests: DemoRequest[]
  activity: RecentActivity[]
}

function daysBefore(date: Date, days: number) {
  const copy = new Date(date)
  copy.setUTCDate(copy.getUTCDate() - days)
  return copy.toISOString()
}

export function createDemo(now = new Date()): DemoState {
  const period = getSummaryPeriod(now)
  const previousCutoff = new Date(`${period}-01T18:00:00Z`)
  previousCutoff.setUTCDate(0)
  const previousPeriod = getSummaryPeriod(previousCutoff)

  const seed: readonly (readonly [
    string, keyof typeof types, number, typeof demoUser | undefined, number, string, string, string,
  ])[] = [
    ['Corregir peso al nacer', 'birth', 0, undefined, 10, '2.4 kg', '3.4 kg', 'Bitácora de pesaje del lote A.'],
    ['Registrar nacimiento de la cordera 067', 'late', 1, demoUser, 8, 'Sin registro de nacimiento', 'Cordera 067 · madre 031', 'Bitácora de partos y ficha de la madre.'],
    ['Rectificar arete del semental', 'tag', 2, reviewer, 7, 'Arete 084', 'Arete 048', 'Referencia de la lectura física del arete.'],
    ['Corregir tipo de parto', 'birth', 3, demoUser, 6, 'Parto simple', 'Parto doble', 'Registro de camada en la bitácora.'],
    ['Registrar nacimiento de los mellizos 102 y 103', 'late', 0, undefined, 5, 'Sin registro de nacimiento', 'Mellizos 102 y 103 · madre 021', 'Bitácora de nacimientos de Los Encinos.'],
    ['Corregir sexo de la cría 042', 'birth', 1, demoUser, 3, 'Macho', 'Hembra', 'Ficha de revisión física de la cría.'],
    ['Rectificar arete de la cordera', 'tag', 2, undefined, 2, 'Arete 121', 'Arete 112', 'Inventario de identificación del rancho.'],
    ['Actualizar la madre registrada', 'birth', 3, reviewer, 1, 'Madre 014', 'Madre 041', 'Bitácora del corral de maternidad.'],
  ]

  const makeRequests = (cutoff: Date, snapshotPeriod: string, count: number): DemoRequest[] =>
    seed.slice(0, count).map(([title, type, ranch, responsible, age, original, proposed, evidence], index) => {
      const reference = `SOL-${snapshotPeriod.replace('-', '')}-${String(index + 1).padStart(2, '0')}`
      const firstAttendedAt = index === 3 ? daysBefore(cutoff, 2) : undefined
      return {
        id: reference, reference, period: snapshotPeriod, title, type: types[type], ranch: ranches[ranch],
        responsible, receivedAt: daysBefore(cutoff, age),
        firstAttentionOverdue: age >= 7 && !firstAttendedAt, firstAttendedAt,
        submittedBy: ['Mariana Ríos', 'Bruno Salas', 'Elena Soto', 'Raúl Luna'][ranch],
        original, proposed, evidence,
      }
    })

  const requests = [...makeRequests(now, period, seed.length), ...makeRequests(previousCutoff, previousPeriod, 4)]
  return {
    period,
    ranchCounts: { [period]: 12, [previousPeriod]: 10 },
    requests,
    activity: [
      { id: 'affiliation', occurredAt: now.toISOString(), description: 'Afiliación activada', context: 'Rancho Las Palmas' },
      { id: 'attention', occurredAt: daysBefore(now, 2), description: 'Primera atención registrada', context: 'Rancho Las Palmas', requestId: requests[3].id },
      { id: 'received', occurredAt: requests[7].receivedAt, description: 'Solicitud de corrección recibida', context: 'Rancho Las Palmas', requestId: requests[7].id },
      { id: 'past-affiliation', occurredAt: previousCutoff.toISOString(), description: 'Expediente de afiliación actualizado', context: 'Rancho La Loma' },
    ],
  }
}

export function loadDemo() {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) {
      const data = JSON.parse(saved) as DemoState
      if (data.period === getSummaryPeriod() && Array.isArray(data.requests) && Array.isArray(data.activity) && data.ranchCounts) return data
    }
  } catch {
    // The demo also runs with in-memory state when browser storage is unavailable.
  }
  return createDemo()
}

export function saveDemo(state: DemoState) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
  } catch {
    // Keep the current session usable if the browser cannot persist the demo.
  }
}

export function toSummaryData(state: DemoState): Record<string, SummaryData> {
  return Object.fromEntries(Object.entries(state.ranchCounts).map(([period, activeRanchCount]) => [
    period, {
      activeRanchCount,
      currentUserId: demoUser.id,
      pendingRequests: state.requests.filter((request) => request.period === period && !request.resolution),
      recentActivity: state.activity.filter((event) => getSummaryPeriod(new Date(event.occurredAt)) === period),
    },
  ]))
}

export function applyDemoAction(state: DemoState, id: string, action: DemoAction, reason = '', now = new Date()): DemoState {
  const request = state.requests.find((item) => item.id === id)
  if (!request || request.resolution) return state

  const occurredAt = now.toISOString()
  let updated: DemoRequest
  let description: string

  switch (action) {
    case 'claim':
      if (request.responsible) return state
      updated = { ...request, responsible: demoUser }
      description = 'Solicitud asignada a Ana Robles'
      break
    case 'attend':
      if (request.responsible?.id !== demoUser.id || request.firstAttendedAt) return state
      updated = { ...request, firstAttendedAt: occurredAt, firstAttentionOverdue: false }
      description = 'Primera atención registrada'
      break
    case 'approve':
    case 'reject': {
      const note = reason.trim()
      if (request.responsible?.id !== demoUser.id || !request.firstAttendedAt || !note) return state
      const result = action === 'approve' ? 'Aprobada' : 'Rechazada'
      updated = { ...request, resolution: { result, reason: note } }
      description = `Solicitud ${result.toLowerCase()}`
      break
    }
  }

  return {
    ...state,
    requests: state.requests.map((item) => item.id === id ? updated : item),
    activity: [{ id: `${id}-${action}`, occurredAt, description, context: updated.ranch.name, requestId: id }, ...state.activity],
  }
}
