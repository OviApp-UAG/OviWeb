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
  status?: string
  bornAt?: string
  mother?: string
  father?: string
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
  acceptedConditions?: readonly string[]
  history: Event[]
  followUps: FollowUp[]
}

const date = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'America/Mexico_City' })
const dateTime = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' })

export function formatDate(value: string) {
  return date.format(new Date(value.length === 10 ? value + 'T12:00:00-06:00' : value))
}

export function formatDateTime(value: string) {
  return dateTime.format(new Date(value))
}
