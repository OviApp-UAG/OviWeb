import { useEffect, useRef, useState } from 'react'
import { useResource } from '../../api/useResource'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import type { DemoAnimal, DemoRanchRecord } from '../../demo/ranchData'
import { requestHref } from '../../features/association/requests'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { ranchDate, requestDate, requestKind, statuses } from '../Requests/affiliationRequests'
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

const recordTabs = ['Resumen', 'Inventario', 'Nacimientos', 'Solicitudes', 'Historial de afiliación'] as const

function SharedRecord({ ranch, associationId, canReadArchive, canReadRequests, close }: {
  ranch: SharedRanch; associationId: string; canReadArchive: boolean; canReadRequests: boolean; close: () => void
}) {
  const [tab, setTab] = useState<(typeof recordTabs)[number]>('Resumen')
  const [revision, setRevision] = useState(0)
  const resource = useResource<DemoRanchRecord>(
    `/associations/${encodeURIComponent(associationId)}/ranches/${encodeURIComponent(ranch.id)}/record/`, revision,
  )
  const record = resource.result?.data
  return <div className={`${ui.panel} ${styles.sharedRecord}`}>
    <h2>{ranch.nombre}</h2>
    <p>Consulta institucional de solo lectura.</p>
    <div className={ui.tabs} role="group" aria-label="Secciones del expediente">
      {recordTabs.filter((item) => item !== 'Solicitudes' || canReadRequests).map((item) =>
        <button key={item} type="button" aria-pressed={tab === item} onClick={() => setTab(item)}>{item}</button>)}
    </div>
    {tab === 'Resumen' && <dl>
      <div><dt>Ubicación</dt><dd>{[location(ranch), ranch.pais].filter(Boolean).join(', ') || 'Sin ubicación registrada'}</dd></div>
      {ranch.ubicacion_descriptiva && <div><dt>Referencia de ubicación</dt><dd>{ranch.ubicacion_descriptiva}</dd></div>}
      <div><dt>UPP</dt><dd>{ranch.upp || 'Sin UPP registrada'}</dd></div>
      <div><dt>Zona horaria</dt><dd>{ranch.timezone}</dd></div>
      <div><dt>Afiliación</dt><dd>{affiliationLabels[ranch.affiliation.status]}</dd></div>
      {record && <div><dt>Fecha de afiliación</dt><dd>{ranchDate(record.affiliationDate)}</dd></div>}
    </dl>}
    {tab !== 'Solicitudes' && <ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />}
    {tab === 'Inventario' && record && <RanchInventory animals={record.inventory} />}
    {tab === 'Nacimientos' && record && <RanchTable label="Nacimientos registrados"
      columns={['Fecha', 'Madre', 'Crías', 'Estado']}
      rows={record.births.map((birth) => ({ id: birth.mother + birth.date, cells: [
        ranchDate(birth.date), birth.mother, birth.offspring.join(', '), birth.state,
      ] }))} />}
    {tab === 'Solicitudes' && canReadRequests && <RanchRequests associationId={associationId} ranchId={ranch.id} />}
    {tab === 'Historial de afiliación' && record && <>
      <RanchTable label="Historial de afiliación" columns={['Fecha', 'Movimiento']}
        rows={record.history.map((event) => ({ id: event.title + event.date, cells: [ranchDate(event.date), event.title] }))} />
      {canReadArchive && <p><a href="#ranchos-afiliados/archivo">Consultar el archivo institucional</a></p>}
    </>}
    <button type="button" className={ui.textAction} onClick={close}>Cerrar expediente</button>
  </div>
}

export function RanchInventory({ animals }: { animals: DemoAnimal[] }) {
  const [folio, setFolio] = useState('')
  const selected = animals.find((animal) => animal.folio === folio)
  return <>
    <RanchTable label="Inventario compartido" columns={['Folio', 'Sexo', 'Raza', 'Etapa', 'Estado', 'Acción']}
      rows={animals.map((animal) => ({ id: animal.folio, cells: [
        animal.folio, animal.sexo, animal.raza, animal.etapa, animal.estado,
        <button key="ficha" type="button" className={ui.textAction} aria-expanded={animal.folio === folio}
          onClick={() => setFolio(animal.folio)}>Ver ficha</button>,
      ] }))} />
    {selected && <section aria-label={`Ficha de ${selected.folio}`}>
      <h3>Ficha individual · {selected.folio}</h3>
      <dl>
        <div><dt>Nacimiento</dt><dd>{ranchDate(selected.nacimiento)}</dd></div>
        <div><dt>Peso al nacer</dt><dd>{selected.pesoAlNacer == null ? 'Sin registro' : selected.pesoAlNacer.toLocaleString('es-MX') + ' kg'}</dd></div>
        <div><dt>Madre</dt><dd>{selected.madre ?? 'Sin registro'}</dd></div>
        <div><dt>Padre</dt><dd>{selected.padre ?? 'Sin registro'}</dd></div>
      </dl>
      <button type="button" className={ui.textAction} onClick={() => setFolio('')}>Cerrar ficha</button>
    </section>}
  </>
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
