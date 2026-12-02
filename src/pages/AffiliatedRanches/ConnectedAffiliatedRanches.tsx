import { useEffect, useRef, useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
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
          <p>Consulta los ranchos y la información que comparten con la asociación activa.</p>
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
  const [selectedId, setSelectedId] = useState<string>()
  const record = useRef<HTMLElement>(null)
  const params = new URLSearchParams({ page: String(page), page_size: '25' })
  if (filters.name) params.set('nombre', filters.name)
  if (filters.status) params.set('affiliation_status', filters.status)
  const resource = useResource<SharedRanch[]>(`/associations/${encodeURIComponent(associationId)}/ranches/?${params}`, revision)
  const ranches = resource.result?.data.filter((ranch) => ranch.affiliation?.association_id === associationId) ?? []
  const selected = ranches.find(({ id }) => id === selectedId)

  useEffect(() => {
    if (selected) record.current?.focus()
  }, [selected])

  return <>
    <form className={`${ui.panel} ${styles.filters}`} aria-label="Filtros de ranchos" onSubmit={(event) => {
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
      <div className={styles.sharedTable}>
        <RanchTable label="Ranchos afiliados" columns={['Rancho', 'Ubicación', 'UPP', 'Estado de afiliación', 'Acción']}
          rows={ranches.map((ranch) => ({
            id: ranch.id,
            cells: [
              ranch.nombre,
              location(ranch) || 'Sin ubicación registrada',
              ranch.upp || 'Sin UPP registrada',
              <span key="affiliation" className={styles.status} data-status={ranch.affiliation.status}>
                {affiliationLabels[ranch.affiliation.status]}
              </span>,
              <button key="record" id={`shared-ranch-${ranch.id}`} type="button" className={ui.textAction}
                aria-label={`Ver expediente de ${ranch.nombre}`} aria-expanded={selected?.id === ranch.id}
                aria-controls={selected?.id === ranch.id ? 'shared-ranch-record' : undefined}
                onClick={() => setSelectedId(ranch.id)}>Ver expediente</button>,
            ],
          }))} />
      </div>
      <Pager pagination={resource.result.meta.pagination} onPage={(next) => {
        setSelectedId(undefined)
        setPage(next)
      }} />
    </>}
    {selected && (
      <section id="shared-ranch-record" ref={record} tabIndex={-1} className={styles.record} aria-labelledby="shared-ranch-title">
        <h2 id="shared-ranch-title">Expediente del rancho</h2>
        <SharedRecord key={selected.id} ranch={selected} associationId={associationId} canReadArchive={canReadArchive} canReadRequests={canReadRequests}
          close={() => {
            document.getElementById(`shared-ranch-${selected.id}`)?.focus()
            setSelectedId(undefined)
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
  return <div className={`${ui.panel} ${styles.sharedRecord}`}>
    <h2>{ranch.nombre}</h2>
    <p>Consulta institucional de solo lectura.</p>
    <div className={ui.tabs} role="group" aria-label="Secciones del expediente">
      {visibleTabs.map((item) =>
        <button key={item} type="button" aria-pressed={activeTab === item} onClick={() => setTab(item)}>{item}</button>)}
    </div>
    {activeTab === 'Resumen' && <dl>
      <div><dt>Ubicación</dt><dd>{[location(ranch), ranch.pais].filter(Boolean).join(', ') || 'Sin ubicación registrada'}</dd></div>
      {ranch.ubicacion_descriptiva && <div><dt>Referencia de ubicación</dt><dd>{ranch.ubicacion_descriptiva}</dd></div>}
      <div><dt>UPP</dt><dd>{ranch.upp || 'Sin UPP registrada'}</dd></div>
      <div><dt>Zona horaria</dt><dd>{ranch.timezone}</dd></div>
      <div><dt>Afiliación</dt><dd>{affiliationLabels[ranch.affiliation.status]}</dd></div>
    </dl>}
    {activeTab === 'Inventario' && <p>El inventario, la ficha individual y la genealogía requieren una consulta limitada a la asociación activa.</p>}
    {activeTab === 'Nacimientos' && <p>Los nacimientos confirmados requieren una consulta limitada a la asociación activa.</p>}
    {activeTab === 'Solicitudes' && <RanchRequests associationId={associationId} ranchId={ranch.id} />}
    {activeTab === 'Indicadores' && <RanchIndicators inRecord ranch={{ id: ranch.id, name: ranch.nombre }}
      scopePath={`/associations/${encodeURIComponent(associationId)}/ranches/${encodeURIComponent(ranch.id)}`} />}
    {activeTab === 'Historial de afiliación' && <p>El historial de afiliación por rancho requiere una consulta limitada a la asociación activa.
      {canReadArchive && <> <a href="#ranchos-afiliados/archivo">Consultar el archivo institucional</a>.</>}</p>}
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
