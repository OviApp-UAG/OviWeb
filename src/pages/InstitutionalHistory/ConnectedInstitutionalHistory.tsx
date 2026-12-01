import { useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { RanchData } from '../../api/types'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { ranchDate, requestDate } from '../Requests/affiliationRequests'
import styles from '../Connected/Connected.module.css'

export type AuditEvent = {
  id: string; action: string; resource_type: string; actor_name?: string; actor_type: string;
  fecha_registro: string; fecha_efectiva: string | null; motivo: string; before_version: number | null; after_version: number | null;
  changes: { field: string; before?: unknown; after?: unknown }[]
}

const actions: Record<string, string> = { CREATE: 'Alta', UPDATE: 'Actualización', CORRECT: 'Corrección', RESOLVE: 'Resolución', CANCEL: 'Cancelación', ANNUL: 'Anulación' }
const resources: Record<string, string> = { ANIMAL: 'Animal', ANIMALFACT: 'Movimientos del animal', FOLIOESTANCIA: 'Folio',
  MEDICION: 'Medición', PARTO: 'Parto', CRIAPARTO: 'Cría', GESTACION: 'Gestación', REPRODUCTIVEASSESSMENT: 'Evaluación reproductiva',
  ESTANCIAANIMAL: 'Estancia', EVENTOREPRODUCTIVO: 'Evento reproductivo', PARENTAGE: 'Parentesco', HEALTHAPPLICATION: 'Tratamiento',
  WITHDRAWALALERT: 'Alerta de retiro', FINANCIALPERIOD: 'Periodo financiero', FINANCIALENTRY: 'Ingreso o gasto', FINANCIALPAYMENT: 'Pago',
  INGREDIENTVERSION: 'Ingrediente', NUTRITIONPROFILEVERSION: 'Perfil nutricional', FORMULAEVALUATION: 'Evaluación de fórmula', FORMULAVERSION: 'Fórmula' }
const fieldNames: Record<string, string> = { fecha_efectiva: 'Fecha efectiva', estado_registro: 'Estado del registro',
  raza_codigo: 'Raza', color_codigo: 'Color', fecha_nacimiento: 'Nacimiento', fraccion: 'Fracción', via: 'Vía' }
const internalField = /(?:^id$|_ids?$|UUID)/i
const idPattern = /\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/gi
const fieldLabel = (field: string) => fieldNames[field] ?? field.replace(/_/g, ' ').toLocaleLowerCase('es-MX')

function display(value: unknown): string {
  if (value == null) return '—'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (Array.isArray(value)) return value.map(display).join(', ') || '—'
  if (typeof value === 'object') return Object.entries(value).filter(([key]) => !internalField.test(key))
    .map(([key, item]) => `${fieldLabel(key)} (${display(item)})`).join(', ') || '—'
  return String(value).replace(idPattern, 'referencia interna')
}

export function AuditTable({ events }: { events: AuditEvent[] }) {
  return <RanchTable label="Movimientos registrados" columns={['Acción', 'Registro', 'Responsable', 'Cambios']}
    rows={events.map((event) => ({ id: event.id, cells: [
      <span key="action">{actions[event.action] ?? 'Movimiento'} · {resources[event.resource_type.toUpperCase()] ?? 'Registro'}</span>,
      <time key="recorded" dateTime={event.fecha_registro}>{requestDate(event.fecha_registro)}</time>,
      event.actor_name || (event.actor_type === 'SYSTEM' ? 'Automático' : 'Nombre no disponible'),
      <details key="change"><summary>Ver detalle</summary>
        {event.fecha_efectiva && <p>Fecha efectiva <time dateTime={event.fecha_efectiva}>{event.fecha_efectiva.length === 10 ?
          ranchDate(event.fecha_efectiva) : requestDate(event.fecha_efectiva)}</time></p>}
        {event.motivo && <p>{display(event.motivo)}</p>}
        {(event.before_version !== null || event.after_version !== null) &&
          <p>Versión {event.before_version ?? '—'} → {event.after_version ?? '—'}</p>}
        {event.changes.some(({ field }) => !internalField.test(field)) ? <ul>{event.changes.filter(({ field }) => !internalField.test(field)).map(({ field, before, after }, index) =>
          <li key={`${field}:${index}`}>{fieldLabel(field)} · {display(before)} → {display(after)}</li>)}</ul> : <p>Sin cambios de ficha para mostrar.</p>}
      </details>,
    ] }))} />
}

export function ConnectedInstitutionalHistory({ associationId }: { associationId?: string }) {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const hasDirectory = session.user?.memberships.some((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === associationId &&
    Array.isArray(item.permissions) && item.permissions.includes('affiliation.read_shared'))
  return <main id="historial" className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Historial institucional</h1><p>Movimientos compartidos por los ranchos de la asociación activa.</p></div></header>
    {associationId && hasDirectory ? <HistoryRanches associationId={associationId} /> : <p>Se requiere acceso al directorio institucional para seleccionar un rancho.</p>}
  </main>
}

function HistoryRanches({ associationId }: { associationId: string }) {
  const [ranchPage, setRanchPage] = useState(1)
  const [ranchId, setRanchId] = useState('')
  const [revision, setRevision] = useState(0)
  const base = `/associations/${encodeURIComponent(associationId)}`
  const ranches = useResource<RanchData[]>(`${base}/ranches/?page=${ranchPage}&page_size=25`, revision)
  const allowed = ranches.result?.data.filter((item) => item.affiliation?.association_id === associationId)
  const selected = allowed?.find(({ id }) => id === ranchId)
  return <>
    <ResourceState {...ranches} retry={() => setRevision((value) => value + 1)} />
    {allowed && <><div className={styles.fields}><label>Rancho
      <select value={ranchId} onChange={(event) => setRanchId(event.target.value)}>
        <option value="">Selecciona un rancho</option>
        {allowed.map((ranch) => <option value={ranch.id} key={ranch.id}>{ranch.nombre}</option>)}
      </select></label></div>
      <Pager pagination={ranches.result?.meta.pagination} onPage={(page) => { setRanchId(''); setRanchPage(page) }} />
      {!allowed.length && <p>No hay ranchos compartidos disponibles.</p>}
    </>}
    {selected && <section aria-label={`Historial de ${selected.nombre}`}>
      <RanchAudit key={selected.id} path={`${base}/ranches/${encodeURIComponent(selected.id)}/audit-events/`} filterByResource />
    </section>}
  </>
}

export function RanchAudit({ path, filterByResource = false }: { path: string; filterByResource?: boolean }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [recordType, setRecordType] = useState('')
  const [query, setQuery] = useState({ from: '', to: '', recordType: '', page: 1 })
  const [revision, setRevision] = useState(0)
  const params = new URLSearchParams({ page: String(query.page), page_size: '25' })
  if (query.from) params.set('fecha_desde', query.from)
  if (query.to) params.set('fecha_hasta', query.to)
  if (filterByResource && query.recordType) params.set('resource_type', query.recordType)
  const events = useResource<AuditEvent[]>(`${path}?${params}`, revision)
  return <>
    <form className={styles.fields} onSubmit={(event) => { event.preventDefault(); setQuery({ from, to, recordType, page: 1 }) }}>
      <label>Fecha inicial<input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} /></label>
      <label>Fecha final<input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} /></label>
      {filterByResource && <label>Tipo de registro
        <select value={recordType} onChange={(event) => setRecordType(event.target.value)}>
          <option value="">Todos los registros</option>
          {Object.entries(resources).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label>}
      <button>Consultar historial</button>
    </form>
    <ResourceState {...events} retry={() => { setQuery({ ...query, page: 1 }); setRevision((value) => value + 1) }} />
    {events.result && <><AuditTable events={events.result.data} />
      <Pager pagination={events.result.meta.pagination} onPage={(page) => setQuery({ ...query, page })} />
    </>}
  </>
}
