import { useState } from 'react'
import type { AssociationRequest } from '../../features/association/requests'
import { getSummaryPeriod } from '../../features/association/period'
import { optionsFor } from '../../features/association/requests'
import { RequestListTable } from '../../components/RequestListTable/RequestListTable'
import tableStyles from '../../components/RequestListTable/RequestListTable.module.css'
import ui from '../../components/ui/ui.module.css'
import styles from './RequestsPage.module.css'

const statuses = [
  { value: 'Pendiente', label: 'Pendientes' },
  { value: 'Aprobada', label: 'Aprobadas' },
  { value: 'Rechazada', label: 'Rechazadas' },
  { value: 'Cancelada', label: 'Canceladas' },
] as const

const periodFormat = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const numberFormat = new Intl.NumberFormat('es-MX')
const noFilters = { search: '', type: '', period: '', responsible: '' }

function searchText(value: string) {
  return value.trim().toLocaleLowerCase('es-MX').normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

export function RequestsPage({ requests, initialPeriod }: { requests: readonly AssociationRequest[]; initialPeriod: string }) {
  const receivedPeriod = (request: AssociationRequest) => getSummaryPeriod(new Date(request.receivedAt))
  const periods = [...new Set(requests.map(receivedPeriod))].sort().reverse()
  const [status, setStatus] = useState<(typeof statuses)[number]['value']>('Pendiente')
  const [filters, setFilters] = useState({ ...noFilters, period: periods.includes(initialPeriod) ? initialPeriod : '' })
  const [pageSize, setPageSize] = useState(25)
  const [page, setPage] = useState(1)
  const search = searchText(filters.search)
  const matchingFilters = requests.filter((request) => (
    (!search || searchText(request.reference).includes(search) || searchText(request.ranch.name).includes(search)) &&
    (!filters.type || request.type.id === filters.type) &&
    (!filters.period || receivedPeriod(request) === filters.period) &&
    (!filters.responsible || (request.responsible?.id ?? 'unassigned') === filters.responsible)
  ))
  const pendingCount = matchingFilters.filter((request) => !request.resolution).length
  const filtered = matchingFilters.filter((request) => (request.resolution?.result ?? 'Pendiente') === status)
  const selects = [
    { key: 'type', label: 'Tipo', all: 'Todos', options: optionsFor(requests, (request) => request.type) },
    { key: 'period', label: 'Fecha', all: 'Todas', options: periods.map((value) => [value, periodFormat.format(new Date(`${value}-01T00:00:00Z`))]) },
    { key: 'responsible', label: 'Responsable', all: 'Todos', options: [...optionsFor(requests, (request) => request.responsible), ['unassigned', 'Sin asignar']] },
  ] as const
  const filteredCount = filtered.length
  const totalPages = Math.max(1, Math.ceil(filteredCount / pageSize))
  const currentPage = Math.min(page, totalPages)
  const start = (currentPage - 1) * pageSize
  const end = Math.min(start + pageSize, filteredCount)
  const countLabel = `${numberFormat.format(filteredCount)} ${filteredCount === 1 ? 'resultado' : 'resultados'}`
  const hasFilters = Object.values(filters).some(Boolean)

  function updateFilter(key: keyof typeof filters, value: string) {
    setFilters((previous) => ({ ...previous, [key]: value }))
    setPage(1)
  }

  return (
    <main className={ui.page} id="solicitudes-lista" tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div><h1>Solicitudes</h1><p>Consulta y revisión de trámites de la asociación</p></div>
      </header>
      <nav className={ui.sectionNav} aria-label="Bandejas de revisión">
        <a href="#solicitudes" aria-current="page">Solicitudes</a>
        <a href="#solicitudes/duplicados">Posibles duplicados</a>
      </nav>
      <div className={`${ui.tabs} ${styles.statusFilters}`} role="group" aria-label="Estado del trámite">
        {statuses.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={value === status} onClick={() => {
            setStatus(value)
            setPage(1)
          }}>
            {label}{value === 'Pendiente' ? ` (${numberFormat.format(pendingCount)})` : ''}
          </button>
        ))}
      </div>
      <div className={styles.filters} role="group" aria-label="Filtros de solicitudes">
        <input type="search" aria-label="Buscar por folio o rancho" placeholder="Buscar por folio o rancho" value={filters.search} onChange={(event) => updateFilter('search', event.target.value)} />
        {selects.map(({ key, label, all, options }) => (
          <select key={key} aria-label={label} value={filters[key]} onChange={(event) => updateFilter(key, event.target.value)}>
            <option value="">{label}: {all}</option>
            {options.map(([id, name]) => <option key={id} value={id}>{label}: {name}</option>)}
          </select>
        ))}
      </div>
      {hasFilters && (
        <div className={styles.requestActiveFilters}>
          {selects.map(({ key, label, options }) => {
            const name = options.find(([id]) => id === filters[key])?.[1]
            return name && (
              <button key={key} type="button" className={styles.requestFilterChip} aria-label={`Quitar filtro ${label}: ${name}`} onClick={() => updateFilter(key, '')}>
                {label}: {name} <span aria-hidden="true">×</span>
              </button>
            )
          })}
          <button className={ui.textAction} type="button" onClick={() => {
            setFilters(noFilters)
            setPage(1)
          }}>Limpiar filtros</button>
        </div>
      )}
      <p className={styles.requestResultCount} role="status">{countLabel}</p>
      <div className={ui.panel}>
        <RequestListTable linked requests={filtered.slice(start, end)} emptyTitle="No hay solicitudes para mostrar"
          emptyHint={hasFilters ? 'Cambia o limpia los filtros para ampliar la búsqueda.' : 'Este estado no tiene solicitudes.'} />
        <footer className={`${tableStyles.footer} ${styles.pageFooter}`}>
          <p>{filteredCount > 0 ? `${numberFormat.format(start + 1)}–${numberFormat.format(end)} de ${countLabel}` : countLabel}</p>
          <div className={`${tableStyles.pagination} ${styles.pagePagination}`} role="group" aria-label="Paginación de solicitudes">
            <select aria-label="Resultados por página" value={pageSize} onChange={(event) => {
              setPageSize(Number(event.target.value))
              setPage(1)
            }}>
              {[5, 10, 25, 50].map((size) => <option value={size} key={size}>{size} por página</option>)}
            </select>
            <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Anterior</button>
            <span>{currentPage} de {totalPages}</span>
            <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>Siguiente</button>
          </div>
        </footer>
      </div>
      {status === 'Pendiente' && <p className={styles.requestAttentionNote}>«Primera atención vencida» indica una demora en la atención inicial. El trámite sigue pendiente.</p>}
    </main>
  )
}
