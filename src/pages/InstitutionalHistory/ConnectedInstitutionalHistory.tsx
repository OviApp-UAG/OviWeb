import { useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { RanchData } from '../../api/types'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import styles from '../Connected/Connected.module.css'

export type AuditEvent = {
  id: string; action: string; resource_type: string; resource_id: string; actor_id: string | null; actor_type: string;
  fecha_registro: string; fecha_efectiva: string | null; motivo: string; before_version: number | null; after_version: number | null;
  changes: { field: string; before?: unknown; after?: unknown }[]
}

const dateFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
const actions: Record<string, string> = { CREATE: 'Creación', UPDATE: 'Actualización', CORRECT: 'Corrección', RESOLVE: 'Resolución', CANCEL: 'Cancelación' }

function display(value: unknown) {
  if (value == null) return '—'
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

export function AuditTable({ events }: { events: AuditEvent[] }) {
  return <RanchTable label="Movimientos registrados" columns={['Acción', 'Registro', 'Responsable', 'Cambios']}
    rows={events.map((event) => ({ id: event.id, cells: [
      <span key="action">{actions[event.action] ?? event.action} · {event.resource_type}</span>,
      <time key="recorded" dateTime={event.fecha_registro}>{dateFormat.format(new Date(event.fecha_registro))}</time>,
      event.actor_id ?? event.actor_type,
      <details key="change"><summary>Ver detalle</summary>
        <p>Referencia {event.resource_id}</p>
        {event.fecha_efectiva && <p>Fecha efectiva {event.fecha_efectiva}</p>}
        {event.motivo && <p>{event.motivo}</p>}
        {(event.before_version !== null || event.after_version !== null) &&
          <p>Versión {event.before_version ?? '—'} → {event.after_version ?? '—'}</p>}
        <ul>{event.changes.map(({ field, before, after }, index) =>
          <li key={`${field}:${index}`}>{field} · {display(before)} → {display(after)}</li>)}</ul>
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
    {selected && <RanchAudit key={selected.id} path={`${base}/ranches/${encodeURIComponent(selected.id)}/audit-events/`} />}
  </>
}

export function RanchAudit({ path }: { path: string }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [query, setQuery] = useState({ from: '', to: '', page: 1 })
  const [revision, setRevision] = useState(0)
  const params = new URLSearchParams({ page: String(query.page), page_size: '25' })
  if (query.from) params.set('fecha_desde', query.from)
  if (query.to) params.set('fecha_hasta', query.to)
  const events = useResource<AuditEvent[]>(`${path}?${params}`, revision)
  return <>
    <form className={styles.fields} onSubmit={(event) => { event.preventDefault(); setQuery({ from, to, page: 1 }) }}>
      <label>Fecha inicial<input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} /></label>
      <label>Fecha final<input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} /></label>
      <button>Consultar historial</button>
    </form>
    <ResourceState {...events} retry={() => { setQuery({ ...query, page: 1 }); setRevision((value) => value + 1) }} />
    {events.result && <><AuditTable events={events.result.data} />
      <Pager pagination={events.result.meta.pagination} onPage={(page) => setQuery({ ...query, page })} />
    </>}
  </>
}
