import { useEffect, useRef, useState } from 'react'
import { useResource } from '../../api/useResource'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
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
  affiliation: { status: AffiliationStatus }
}

const affiliationLabels: Record<AffiliationStatus, string> = {
  ACTIVE: 'Activa',
  WITHDRAWAL_PENDING: 'Baja en proceso',
}

function location(ranch: SharedRanch) {
  return [ranch.localidad, ranch.municipio, ranch.estado].filter(Boolean).join(', ')
}

export function ConnectedAffiliatedRanches({ associationId }: { associationId?: string }) {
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
        <a href="#ranchos-afiliados/archivo">Archivo institucional</a>
        <a href="#ranchos-propios">Mis ranchos</a>
      </nav>
      {associationId
        ? <SharedRanches key={associationId} associationId={associationId} />
        : <p role="status">Tu cuenta no tiene una asociación activa para consultar ranchos afiliados.</p>}
    </main>
  )
}

function SharedRanches({ associationId }: { associationId: string }) {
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
  const selected = resource.result?.data.find(({ id }) => id === selectedId)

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
          rows={resource.result.data.map((ranch) => ({
            id: ranch.id,
            cells: [
              ranch.nombre,
              location(ranch) || 'Sin ubicación registrada',
              ranch.upp || 'Sin UPP registrada',
              <span key="affiliation" className={styles.status} data-status={ranch.affiliation.status}>
                {affiliationLabels[ranch.affiliation.status]}
              </span>,
              <button key="record" id={`shared-ranch-${ranch.id}`} type="button" className={ui.textAction}
                aria-label={`Ver datos compartidos de ${ranch.nombre}`} aria-expanded={selected?.id === ranch.id}
                aria-controls={selected?.id === ranch.id ? 'shared-ranch-record' : undefined}
                onClick={() => setSelectedId(ranch.id)}>Ver datos compartidos</button>,
            ],
          }))} />
      </div>
      <Pager pagination={resource.result.meta.pagination} onPage={(next) => {
        setSelectedId(undefined)
        setPage(next)
      }} />
    </>}
    {selected && (
      <section id="shared-ranch-record" ref={record} tabIndex={-1} className={`${ui.panel} ${styles.sharedRecord}`} aria-labelledby="shared-ranch-title">
        <h2 id="shared-ranch-title">{selected.nombre}</h2>
        <dl>
          <div><dt>Ubicación</dt><dd>{[location(selected), selected.pais].filter(Boolean).join(', ') || 'Sin ubicación registrada'}</dd></div>
          {selected.ubicacion_descriptiva && <div><dt>Referencia de ubicación</dt><dd>{selected.ubicacion_descriptiva}</dd></div>}
          <div><dt>UPP</dt><dd>{selected.upp || 'Sin UPP registrada'}</dd></div>
          <div><dt>Zona horaria</dt><dd>{selected.timezone}</dd></div>
          <div><dt>Afiliación</dt><dd>{affiliationLabels[selected.affiliation.status]}</dd></div>
        </dl>
        <button type="button" className={ui.textAction} onClick={() => {
          document.getElementById(`shared-ranch-${selected.id}`)?.focus()
          setSelectedId(undefined)
        }}>Cerrar datos compartidos</button>
      </section>
    )}
  </>
}
