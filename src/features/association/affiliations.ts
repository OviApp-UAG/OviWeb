export const demoUser = { id: 'ana', name: 'Ana Robles' }
export const demoReviewers = [demoUser, { id: 'diego', name: 'Diego Vargas' }]

export type Ranch = {
  id: string
  name: string
  municipality: string
  owner: string
  technician?: string
  affiliationDate?: string
  status: 'Activa' | 'En revisión' | 'Suspendida' | 'Baja efectiva'
}

export type Animal = {
  id: string
  sex: 'Hembra' | 'Macho'
  breed: string
  stage: string
  bornAt?: string
  mother?: string
  birthWeight?: string
  tag?: string
  birthType?: string
}

type Event = { at: string; text: string; action: string; actor: { id?: string; name: string } }
type FollowUp = { id: string; reference: string; title: string; status: string }
export type Disposition = 'Cerrar' | 'Remitir al rancho'
export type AffiliationDecision = {
  result: 'Aceptada' | 'Rechazada' | 'Baja confirmada'
  at: string
  reason: string
  followUps: Record<string, Disposition>
}

export type AffiliationCase = {
  id: string
  ranch: Ranch
  receivedAt: string
  deadline?: string
  reviewer: string
  history: Event[]
  followUps: FollowUp[]
}

const date = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'America/Mexico_City' })
const dateTime = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' })
const weekday = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'America/Mexico_City' })

export function formatDate(value: string) {
  return date.format(new Date(value.length === 10 ? value + 'T12:00:00-06:00' : value))
}

export function formatDateTime(value: string) {
  return dateTime.format(new Date(value))
}

export const demoAffiliatedRanches = {
  esperanza: { id: 'esperanza', name: 'La Esperanza', municipality: 'Tepatitlán, Jalisco', owner: 'Ana Martínez', technician: demoUser.name, affiliationDate: '2025-02-12', status: 'Activa' },
  encino: { id: 'encino', name: 'El Encino', municipality: 'Lagos de Moreno, Jalisco', owner: 'José Ramírez', technician: demoReviewers[1].name, affiliationDate: '2025-04-08', status: 'Activa' },
  pinos: { id: 'pinos', name: 'Los Pinos', municipality: 'Arandas, Jalisco', owner: 'Elena Torres', technician: demoUser.name, affiliationDate: '2025-06-21', status: 'En revisión' },
  miguel: { id: 'miguel', name: 'San Miguel', municipality: 'Ocotlán, Jalisco', owner: 'Pedro Gómez', technician: demoReviewers[1].name, affiliationDate: '2024-09-03', status: 'Suspendida' },
} satisfies Record<string, Ranch>

const applicants: Ranch[] = [
  { id: 'canada', name: 'La Cañada', municipality: 'Tepatitlán, Jalisco', owner: 'Marta Ríos', status: 'En revisión' },
  { id: 'laureles', name: 'Los Laureles', municipality: 'Arandas, Jalisco', owner: 'Bruno Salas', status: 'En revisión' },
  { id: 'cedro', name: 'El Cedro', municipality: 'Ocotlán, Jalisco', owner: 'Elena Soto', status: 'En revisión' },
  { id: 'buenavista', name: 'Buenavista', municipality: 'Lagos de Moreno, Jalisco', owner: 'Raúl Luna', status: 'En revisión' },
]

export function createAffiliationCases(now: Date) {
  function createCase(ranch: Ranch, kind: 'alta' | 'baja', daysAgo: number): AffiliationCase {
    const received = new Date(now)
    received.setUTCDate(received.getUTCDate() - daysAgo)
    const receivedAt = received.toISOString()
    // Demo deadlines skip Saturdays and Sundays.
    const limit = new Date(received)
    if (kind === 'baja') {
      for (let remaining = 5; remaining > 0;) {
        limit.setUTCDate(limit.getUTCDate() + 1)
        if (!['Sat', 'Sun'].includes(weekday.format(limit))) remaining--
      }
    }
    return {
      id: `${kind}-${ranch.id}`, ranch, receivedAt,
      deadline: kind === 'baja' ? limit.toISOString() : undefined,
      reviewer: demoUser.name, followUps: [],
      history: [
        { at: receivedAt, action: kind === 'baja' ? 'Solicitud de baja recibida' : 'Solicitud de incorporación recibida',
          actor: { name: ranch.owner }, text: `${ranch.owner} envió la solicitud de ${kind === 'baja' ? 'baja' : 'incorporación'}.` },
        { at: new Date(received.getTime() + 60 * 60 * 1000).toISOString(), action: 'Asignación de responsable',
          actor: demoUser, text: `Solicitud asignada a ${demoUser.name}.` },
      ],
    }
  }
  return {
    applications: applicants.map((ranch, index) => createCase(ranch, 'alta', 5 - index)),
    withdrawals: Object.values(demoAffiliatedRanches).map((ranch, index) => createCase(ranch, 'baja', index < 2 ? 2 : 1)),
  }
}

export const sharedAnimals = {
  esperanza: [
    { id: 'LE-0251', sex: 'Hembra', breed: 'Dorper', stage: 'Adulta', bornAt: '2022-03-14' },
    { id: 'LE-0308', sex: 'Macho', breed: 'Dorper', stage: 'Cordero', bornAt: '2026-01-08', mother: 'LE-0251', birthWeight: '3.20 kg' },
    { id: 'LE-0194', sex: 'Hembra', breed: 'Katahdin', stage: 'Adulta' },
    { id: 'LE-0332', sex: 'Hembra', breed: 'Dorper', stage: 'Cordera', bornAt: '2026-04-22', mother: 'LE-0251', birthType: 'Simple', tag: '032' },
  ],
  encino: [
    { id: 'EE-0031', sex: 'Hembra', breed: 'Dorper', stage: 'Adulta', bornAt: '2023-03-10' },
    { id: 'EE-0042', sex: 'Macho', breed: 'Dorper', stage: 'Cordero', bornAt: '2026-05-09', mother: 'EE-0031', birthWeight: '3.40 kg' },
    { id: 'EE-0084', sex: 'Macho', breed: 'Katahdin', stage: 'Semental', bornAt: '2024-02-18', tag: '084' },
    { id: 'EE-0102', sex: 'Hembra', breed: 'Dorper', stage: 'Cordera', bornAt: '2026-06-02', mother: 'EE-0031', birthType: 'Simple', birthWeight: '2.90 kg' },
  ],
} satisfies Record<string, Animal[]>

export function getRanchDirectory(applications: readonly AffiliationCase[], decisions: Readonly<Record<string, AffiliationDecision>>) {
  const ranches = Object.values(demoAffiliatedRanches).map((ranch): Ranch => (
    decisions[`baja-${ranch.id}`]?.result === 'Baja confirmada' ? { ...ranch, status: 'Baja efectiva' } : ranch
  ))
  for (const { id, ranch } of applications) {
    const decision = decisions[id]
    if (decision?.result === 'Aceptada') {
      ranches.push({ ...ranch, status: 'Activa', affiliationDate: decision.at, technician: demoUser.name })
    }
  }
  return ranches
}
