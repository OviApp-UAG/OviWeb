import { useState } from 'react'
import type { ReactNode } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { RanchData } from '../../api/types'
import { InstitutionalMovementCard } from '../../components/InstitutionalMovementCard/InstitutionalMovementCard'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { ranchDate, requestDate } from '../Requests/affiliationRequests'
import { auditEventTitle, auditResources, type AuditEvent } from './auditEvent'
import styles from './InstitutionalHistory.module.css'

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

function AuditCards({ events, ranch }: { events: AuditEvent[]; ranch?: { id: string; name: string } }) {
  return <ol className={`${styles.list} ${styles.entries}`}>
    {events.map((event) => {
      const date = event.fecha_efectiva
      const effective = date && (date.length === 10 ? ranchDate(date) : requestDate(date))
      const changes = event.changes.filter(({ field }) => !internalField.test(field)).map(({ field, before, after }) => ({
        field: fieldLabel(field), before: display(before), after: display(after),
      }))
      const version = event.before_version !== null || event.after_version !== null
        ? `Versión ${event.before_version ?? '—'} → ${event.after_version ?? '—'}` : ''
      const description = [effective && `Fecha efectiva: ${effective}`, version, !changes.length && 'Sin cambios de ficha para mostrar.']
        .filter(Boolean).join(' · ')
      return <li key={event.id}><InstitutionalMovementCard movement={{
        id: event.id,
        occurredAt: event.fecha_registro,
        action: auditEventTitle(event),
        actor: { name: event.actor_name || (event.actor_type === 'SYSTEM' ? 'Automático' : 'Nombre no disponible') },
        ranches: ranch ? [ranch] : [],
        reference: 'Registro compartido',
        description,
        reason: event.motivo ? display(event.motivo) : undefined,
        changes,
      }} /></li>
    })}
  </ol>
}

export function ConnectedInstitutionalHistory({ associationId }: { associationId?: string }) {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const hasDirectory = session.user?.memberships.some((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === associationId &&
    Array.isArray(item.permissions) && item.permissions.includes('affiliation.read_shared'))
  return <main id="historial" className={ui.page} tabIndex={-1}>
    <header className={`${ui.pageHeader} ${styles.pageHeader}`}><div><h1>Historial institucional</h1><p>Registro de acciones y movimientos realizados en la asociación.</p></div></header>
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
  const selected = allowed?.find(({ id }) => id === ranchId) ?? allowed?.[0]
  const picker = allowed?.length ? <label>Rancho
    <select value={selected?.id ?? ''} onChange={(event) => setRanchId(event.target.value)}>
      {allowed.map((ranch) => <option value={ranch.id} key={ranch.id}>{ranch.nombre}</option>)}
    </select></label> : null
  return <>
    <ResourceState {...ranches} retry={() => setRevision((value) => value + 1)} />
    {ranches.result?.meta.pagination && ranches.result.meta.pagination.total_pages > 1 &&
      <Pager pagination={ranches.result.meta.pagination} onPage={(page) => { setRanchId(''); setRanchPage(page) }} />}
    {allowed?.length === 0 && <p className={styles.empty}>No hay ranchos compartidos disponibles.</p>}
    {selected && <section aria-label={`Historial de ${selected.nombre}`}>
      <RanchAudit key={selected.id} path={`${base}/ranches/${encodeURIComponent(selected.id)}/audit-events/`} filterByResource
        ranch={{ id: selected.id, name: selected.nombre }} picker={picker} />
    </section>}
  </>
}

const emptyQuery = { from: '', to: '', recordType: '', page: 1 }

export function RanchAudit({ path, filterByResource = false, ranch, picker }: {
  path: string; filterByResource?: boolean; ranch?: { id: string; name: string }; picker?: ReactNode
}) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [recordType, setRecordType] = useState('')
  const [query, setQuery] = useState(emptyQuery)
  const [revision, setRevision] = useState(0)
  const params = new URLSearchParams({ page: String(query.page), page_size: '4' })
  if (query.from) params.set('fecha_desde', query.from)
  if (query.to) params.set('fecha_hasta', query.to)
  if (filterByResource && query.recordType) params.set('resource_type', query.recordType)
  const events = useResource<AuditEvent[]>(`${path}?${params}`, revision)
  const total = events.result?.meta.pagination?.total_items
  return <>
    <form className={styles.filterPanel} onSubmit={(event) => { event.preventDefault(); setQuery({ from, to, recordType, page: 1 }) }}>
      <div className={styles.heading}><div><h2>Filtros de consulta</h2><p>Consulta los movimientos autorizados del rancho seleccionado.</p></div>
        <button type="button" className={styles.reset} disabled={!from && !to && !recordType && !query.from && !query.to && !query.recordType}
          onClick={() => { setFrom(''); setTo(''); setRecordType(''); setQuery(emptyQuery) }}>Limpiar filtros</button>
      </div>
      <div className={styles.filters}>
        {picker}
        <label>Fecha inicial<input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>Fecha final<input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} /></label>
        {filterByResource && <label>Tipo de registro
          <select value={recordType} onChange={(event) => setRecordType(event.target.value)}>
            <option value="">Todos los registros</option>
            {Object.entries(auditResources).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
        </label>}
      </div>
      <button className={styles.queryButton} type="submit">Consultar historial</button>
    </form>
    <section className={styles.results} aria-labelledby="connected-history-results">
      <div className={styles.heading}><div><h2 id="connected-history-results">Movimientos registrados</h2>
        <p>Consulta cronológica de las acciones disponibles.</p></div>
        {total !== undefined && <span className={styles.resultCount}>{total} {total === 1 ? 'movimiento' : 'movimientos'}</span>}
      </div>
      <ResourceState {...events} retry={() => { setQuery({ ...query, page: 1 }); setRevision((value) => value + 1) }} />
      {events.result && <>
        {events.result.data.length ? <AuditCards events={events.result.data} ranch={ranch} /> :
          <p className={styles.empty}>No hay movimientos para los filtros seleccionados.</p>}
        <Pager pagination={events.result.meta.pagination} onPage={(page) => setQuery({ ...query, page })} />
      </>}
    </section>
  </>
}
