import { useEffect, useRef, useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import recordStyles from '../../components/RanchRecord/RanchRecord.module.css'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { requestHref } from '../../features/association/requests'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { RanchIndicators } from '../InstitutionalData/RanchReports'
import { requestDate, requestKind, statuses } from '../Requests/affiliationRequests'
import type { AffiliationRequest } from '../Requests/affiliationRequests'
import styles from './AffiliatedRanches.module.css'

type AffiliationStatus = 'ACTIVE' | 'WITHDRAWAL_PENDING'
type SharedRanch = {
  id: string
  nombre: string
  pais: string
  estado: string
  municipio: string
  localidad: string
  ubicacion_descriptiva: string
  timezone: string
  upp: string | null
  affiliation: { association_id: string; status: AffiliationStatus }
}

const affiliationLabels: Record<AffiliationStatus, string> = {
  ACTIVE: 'Activa',
  WITHDRAWAL_PENDING: 'Baja en proceso',
}

function location(ranch: SharedRanch) {
  return [ranch.localidad, ranch.municipio, ranch.estado].filter(Boolean).join(', ')
}

export function ConnectedAffiliatedRanches({ associationId, canReadRanches, canReadArchive, canReadRequests }: {
  associationId?: string; canReadRanches: boolean; canReadArchive: boolean; canReadRequests: boolean
}) {
  return (
    <main className={ui.page} id="ranchos-afiliados" tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div>
          <h1>Ranchos afiliados</h1>
          <p>Consulta los ranchos vinculados a la asociación y su información compartida.</p>
        </div>
      </header>
      <nav className={ui.sectionNav} aria-label="Expedientes institucionales">
        <a href="#ranchos-afiliados" aria-current="page">Ranchos afiliados</a>
        {canReadArchive && <a href="#ranchos-afiliados/archivo">Archivo institucional</a>}
      </nav>
      {associationId && canReadRanches
        ? <SharedRanches key={associationId} associationId={associationId} canReadRequests={canReadRequests} canReadArchive={canReadArchive} />
        : <p role="status">Tu perfil necesita acceso al expediente compartido de esta asociación.</p>}
    </main>
  )
}

function SharedRanches({ associationId, canReadRequests, canReadArchive }: {
  associationId: string; canReadRequests: boolean; canReadArchive: boolean
}) {
  const [name, setName] = useState('')
  const [status, setStatus] = useState<AffiliationStatus | ''>('')
  const [filters, setFilters] = useState({ name: '', status: '' })
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [searchError, setSearchError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>()
  const record = useRef<HTMLElement>(null)
  const focusSelection = useRef(false)
  const params = new URLSearchParams({ page: String(page), page_size: '25' })
  if (filters.name) params.set('nombre', filters.name)
  if (filters.status) params.set('affiliation_status', filters.status)
  const resource = useResource<SharedRanch[]>(`/associations/${encodeURIComponent(associationId)}/ranches/?${params}`, revision)
  const ranches = resource.result?.data.filter((ranch) => ranch.affiliation?.association_id === associationId) ?? []
  const count = resource.result?.meta.pagination?.total_items ?? ranches.length
  const selected = selectedId === null ? undefined : ranches.find(({ id }) => id === selectedId) ?? ranches[0]

  useEffect(() => {
    if (!selected || !focusSelection.current) return
    focusSelection.current = false
    record.current?.focus()
  }, [selected])

  return <>
    <form className={`${ui.panel} ${styles.filters} ${styles.connectedFilters}`} aria-label="Filtros de ranchos" onSubmit={(event) => {
      event.preventDefault()
      const nameFilter = name.trim()
      if ([...nameFilter].length === 1) {
        setSearchError('Escribe al menos dos caracteres para buscar un rancho.')
        return
      }
      setSearchError('')
      setSelectedId(undefined)
      setFilters({ name: nameFilter, status })
      setPage(1)
    }}>
      <label>Nombre
        <input type="search" placeholder="Buscar rancho" maxLength={120} value={name}
          aria-invalid={Boolean(searchError)} aria-describedby={searchError ? 'shared-ranches-search-error' : undefined}
          onChange={(event) => { setName(event.target.value); setSearchError('') }} />
      </label>
      <label>Estado de afiliación
        <select value={status} onChange={(event) => setStatus(event.target.value as AffiliationStatus | '')}>
          <option value="">Todos los estados</option>
          <option value="ACTIVE">{affiliationLabels.ACTIVE}</option>
          <option value="WITHDRAWAL_PENDING">{affiliationLabels.WITHDRAWAL_PENDING}</option>
        </select>
      </label>
      <button className={styles.applyFilters}>Aplicar filtros</button>
    </form>
    {searchError && <p id="shared-ranches-search-error" role="alert">{searchError}</p>}
    <ResourceState {...resource} retry={() => {
      setSelectedId(undefined)
      setRevision((current) => current + 1)
    }} />
    {resource.result && <>
      <div className={styles.tableHeading}>
        <strong role="status">{count} {count === 1 ? 'rancho' : 'ranchos'}</strong>
        <span>Solo información institucional compartida</span>
      </div>
      <RanchTable label="Ranchos vinculados" columns={['Rancho', 'Municipio y estado', 'UPP', 'Estado de afiliación', 'Acción']}
        rows={ranches.map((ranch) => ({
          id: ranch.id,
          cells: [
            ranch.nombre,
            [ranch.municipio, ranch.estado].filter(Boolean).join(', ') || 'Sin ubicación registrada',
            ranch.upp || 'Sin UPP registrada',
            <span key="affiliation" className={styles.status} data-status={ranch.affiliation.status}>
              {affiliationLabels[ranch.affiliation.status]}
            </span>,
            <button key="record" id={`shared-ranch-${ranch.id}`} type="button" className={ui.textAction}
              aria-label={`Ver expediente de ${ranch.nombre}`} aria-expanded={selected?.id === ranch.id}
              aria-controls={selected ? 'shared-ranch-record' : undefined}
              onClick={() => {
                if (record.current) record.current.focus()
                else focusSelection.current = true
                setSelectedId(ranch.id)
              }}>Ver expediente</button>,
          ],
        }))} />
      <Pager pagination={resource.result.meta.pagination} showResultCount={false} onPage={(next) => {
        setSelectedId(undefined)
        setPage(next)
      }} />
    </>}
    {selected && (
      <section id="shared-ranch-record" ref={record} tabIndex={-1} className={styles.record} aria-labelledby="shared-ranch-title">
        <div className={styles.recordHeading}>
          <h2 id="shared-ranch-title">Expediente del rancho</h2>
          <span>Consulta de solo lectura</span>
        </div>
        <SharedRecord key={selected.id} ranch={selected} associationId={associationId} canReadArchive={canReadArchive} canReadRequests={canReadRequests}
          close={() => {
            document.getElementById(`shared-ranch-${selected.id}`)?.focus()
            setSelectedId(null)
          }} />
      </section>
    )}
  </>
}

const recordTabs = ['Resumen', 'Inventario', 'Nacimientos', 'Solicitudes', 'Historial de afiliación', 'Indicadores'] as const

function SharedRecord({ ranch, associationId, canReadArchive, canReadRequests, close }: {
  ranch: SharedRanch; associationId: string; canReadArchive: boolean; canReadRequests: boolean; close: () => void
}) {
  const [tab, setTab] = useState<(typeof recordTabs)[number]>('Resumen')
  const session = useSession()
  const membership = session.user?.memberships.find((link) => link.scope_type === 'ASSOCIATION' && link.scope_id === associationId)
  const canReadIndicators = membership?.permissions.includes('animal.read') === true
  const visibleTabs = recordTabs.filter((item) => (item !== 'Solicitudes' || canReadRequests) && (item !== 'Indicadores' || canReadIndicators))
  const activeTab = visibleTabs.includes(tab) ? tab : 'Resumen'
  return <div className={`${ui.panel} ${recordStyles.record}`}>
    <header className={recordStyles.heading}>
      <div>
        <h3>{ranch.nombre}</h3>
        <p>{location(ranch) || 'Sin ubicación registrada'}</p>
      </div>
      <span className={styles.status} data-status={ranch.affiliation.status}>{affiliationLabels[ranch.affiliation.status]}</span>
    </header>
    <p className={recordStyles.note}>Información que el rancho comparte con la asociación activa.</p>
    <div className={`${ui.tabs} ${recordStyles.tabs}`} role="group" aria-label="Secciones del expediente">
      {visibleTabs.map((item) =>
        <button key={item} type="button" aria-pressed={activeTab === item} onClick={() => setTab(item)}>{item}</button>)}
    </div>
    <div className={recordStyles.content}>
      {activeTab === 'Resumen' && <dl className={recordStyles.metadata}>
        <div><dt>Ubicación</dt><dd>{[location(ranch), ranch.pais].filter(Boolean).join(', ') || 'Sin ubicación registrada'}</dd></div>
        {ranch.ubicacion_descriptiva && <div><dt>Referencia de ubicación</dt><dd>{ranch.ubicacion_descriptiva}</dd></div>}
        <div><dt>UPP</dt><dd>{ranch.upp || 'Sin UPP registrada'}</dd></div>
        <div><dt>Zona horaria</dt><dd>{ranch.timezone}</dd></div>
      </dl>}
      {activeTab === 'Inventario' && <div>
        <h4>Inventario compartido</h4>
        <p className={recordStyles.note}>El inventario, la ficha individual y la genealogía requieren una consulta limitada a la asociación activa.</p>
      </div>}
      {activeTab === 'Nacimientos' && <div>
        <h4>Nacimientos compartidos</h4>
        <p className={recordStyles.note}>Los nacimientos confirmados requieren una consulta limitada a la asociación activa.</p>
      </div>}
      {activeTab === 'Solicitudes' && <RanchRequests associationId={associationId} ranchId={ranch.id} />}
      {activeTab === 'Indicadores' && <RanchIndicators inRecord ranch={{ id: ranch.id, name: ranch.nombre }}
        scopePath={`/associations/${encodeURIComponent(associationId)}/ranches/${encodeURIComponent(ranch.id)}`} />}
      {activeTab === 'Historial de afiliación' && <p className={recordStyles.note}>El historial de afiliación por rancho requiere una consulta limitada a la asociación activa.
        {canReadArchive && <> <a href="#ranchos-afiliados/archivo">Consultar el archivo institucional</a>.</>}</p>}
    </div>
    <button type="button" className={ui.textAction} onClick={close}>Cerrar expediente</button>
  </div>
}

function RanchRequests({ associationId, ranchId }: { associationId: string; ranchId: string }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const params = new URLSearchParams({ ranch_id: ranchId, page: String(page), page_size: '25' })
  const resource = useResource<AffiliationRequest[]>(`/associations/${encodeURIComponent(associationId)}/affiliation-requests/?${params}`, revision)
  return <>
    <h3>Trámites de afiliación</h3>
    <ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {resource.result && <>
      <RanchTable label="Trámites de afiliación de este rancho" columns={['Trámite', 'Recepción', 'Estado']}
        rows={resource.result.data.filter((item) => item.association_id === associationId && item.ranch_id === ranchId)
          .map((item) => ({ id: item.id, cells: [
            <a key="request" href={requestHref(item.id, associationId)}>{requestKind(item.kind)}</a>,
            requestDate(item.requested_at), statuses.find(({ value }) => value === item.status)?.singular ?? '—',
          ] }))} />
      <Pager pagination={resource.result.meta.pagination} onPage={setPage} />
    </>}
  </>
}
