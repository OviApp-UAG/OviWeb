import { useEffect, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import tableStyles from '../../components/RequestListTable/RequestListTable.module.css'
import ui from '../../components/ui/ui.module.css'
import { getSummaryPeriod } from '../../features/association/period'
import { requestHref } from '../../features/association/requests'
import { ResourceState } from '../Connected/ResourceState'
import { ReviewNavigation } from '../Connected/ReviewNavigation'
import detailStyles from '../RequestDetail/RequestDetail.module.css'
import { ConnectedRequestDetail } from './ConnectedRequestDetail'
import { findRequest, requestDate, requestKind, requestsPath, statuses } from './affiliationRequests'
import type { AffiliationRequest, RequestStatus } from './affiliationRequests'
import styles from './RequestsPage.module.css'

type InboxFilters = { ranch: string; kind: string; period: string; requester: string }
type InboxQuery = { status: RequestStatus; page: number; pageSize: number; filters: InboxFilters }

const emptyFilters: InboxFilters = { ranch: '', kind: '', period: '', requester: '' }
const numberFormat = new Intl.NumberFormat('es-MX')

function searchText(value: string) {
  return value.trim().toLocaleLowerCase('es-MX').normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

function matchesFilters(request: AffiliationRequest, filters: InboxFilters) {
  const received = new Date(request.requested_at)
  return searchText(request.ranch_name ?? '').includes(searchText(filters.ranch)) &&
    (!filters.kind || request.kind === filters.kind) &&
    (!filters.period || (!Number.isNaN(received.getTime()) && getSummaryPeriod(received) === filters.period)) &&
    searchText(request.requested_by?.nombre ?? '').includes(searchText(filters.requester))
}

export function ConnectedRequests({ associationId, requestId }: { associationId?: string; requestId?: string }) {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const association = session.user?.memberships.find((membership) =>
    membership.scope_type === 'ASSOCIATION' && membership.scope_id === associationId)
  if (!associationId || !Array.isArray(association?.permissions) || !association.permissions.includes('affiliation.resolve')) {
    return (
      <main className={ui.page} id={requestId ? 'solicitud-detalle' : 'solicitudes-lista'} tabIndex={-1}>
        <header className={ui.pageHeader}><h1>Solicitudes</h1></header>
        {!requestId && <ReviewNavigation current="affiliations" associationId={associationId} />}
        <p>{association ? 'Tu perfil no tiene permiso para consultar las solicitudes de esta asociación.' : requestId ?
          'La solicitud no está disponible para tus asociaciones.' : 'Selecciona una asociación para consultar sus solicitudes de alta y baja.'}</p>
        {requestId && <a href="#solicitudes">Volver a Solicitudes</a>}
      </main>
    )
  }
  return <AssociationRequests key={`${session.user?.id}:${session.generation}:${associationId}`} associationId={associationId}
    requestId={requestId} />
}

function AssociationRequests({ associationId, requestId }: { associationId: string; requestId?: string }) {
  const [query, setQuery] = useState<InboxQuery>({ status: 'PENDING', page: 1, pageSize: 25, filters: emptyFilters })
  if (requestId) return <SelectedRequest key={requestId} associationId={associationId} requestId={requestId} />
  return <RequestInbox associationId={associationId} query={query} setQuery={setQuery} />
}

function RequestInbox({ associationId, query, setQuery }: {
  associationId: string
  query: InboxQuery
  setQuery: (query: InboxQuery) => void
}) {
  const { status, page, pageSize, filters } = query
  const [revision, setRevision] = useState(0)
  const hasFilters = Object.values(filters).some((value) => value.trim())
  const requests = useResource<AffiliationRequest[]>(hasFilters ? undefined : requestsPath(associationId, page, pageSize, status), revision)
  const [search, setSearch] = useState<{ status: RequestStatus; revision: number; requests?: AffiliationRequest[]; error?: string }>()
  const searchResult = search?.status === status && search.revision === revision ? search : undefined

  // OviAPI pagina por estado. Los filtros que no admite el contrato se aplican a todas sus páginas, no solo a la visible.
  useEffect(() => {
    if (!hasFilters) return
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      const found = new Map<string, AffiliationRequest>()
      for (let next = 1; ; next++) {
        signal.throwIfAborted()
        const result = await apiSession.request<AffiliationRequest[]>(requestsPath(associationId, next, 100, status), { signal })
        for (const request of result.data) if (request.association_id === associationId) found.set(request.id, request)
        if (!result.meta.pagination?.has_next) return Array.from(found.values())
      }
    }
    void load().then((requests) => {
      if (!signal.aborted) setSearch({ status, revision, requests })
    }, (error: unknown) => {
      if (!signal.aborted) setSearch({ status, revision, error: error instanceof Error ? error.message : 'No se pudo filtrar la bandeja.' })
    })
    return () => controller.abort()
  }, [associationId, hasFilters, status, revision])

  const matching = hasFilters ? searchResult?.requests?.filter((request) => matchesFilters(request, filters)) : undefined
  const metadata = requests.result?.meta.pagination
  const pages = matching ? Math.max(1, Math.ceil(matching.length / pageSize)) : metadata?.total_pages ?? 1
  const currentPage = matching ? Math.min(page, pages) : metadata?.page ?? page
  const start = (currentPage - 1) * pageSize
  const rows = matching?.slice(start, start + pageSize) ?? requests.result?.data.filter((request) => request.association_id === associationId)
  const total = matching?.length ?? metadata?.total_items ?? rows?.length
  const error = hasFilters ? searchResult?.error : requests.error
  const loading = hasFilters ? !searchResult : requests.loading
  const countLabel = total === undefined ? '' : `${numberFormat.format(total)} ${total === 1 ? 'resultado' : 'resultados'}`

  function updateFilter(name: keyof InboxFilters, value: string) {
    setQuery({ ...query, page: 1, filters: { ...filters, [name]: value } })
  }

  return (
    <main className={ui.page} id="solicitudes-lista" tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div><h1>Solicitudes</h1><p>Altas y bajas de afiliación de la asociación activa.</p></div>
      </header>
      <ReviewNavigation current="affiliations" associationId={associationId} />
      <div className={`${ui.tabs} ${styles.statusFilters}`} role="group" aria-label="Estado del trámite">
        {statuses.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={value === status}
            onClick={() => setQuery({ ...query, status: value, page: 1 })}>
            {label}{value === status && total !== undefined ? ` (${numberFormat.format(total)})` : ''}
          </button>
        ))}
      </div>
      <div className={`${styles.filters} ${styles.connectedFilters}`} role="group" aria-label="Filtros de solicitudes">
        <label>Rancho<input type="search" placeholder="Buscar por rancho" value={filters.ranch}
          onChange={(event) => updateFilter('ranch', event.target.value)} /></label>
        <label>Tipo<select value={filters.kind} onChange={(event) => updateFilter('kind', event.target.value)}>
          <option value="">Todos los tipos</option>
          <option value="AFFILIATION">Alta de afiliación</option>
          <option value="WITHDRAWAL">Baja de afiliación</option>
        </select></label>
        <label>Periodo<input type="month" value={filters.period} onChange={(event) => updateFilter('period', event.target.value)} /></label>
        <label>Solicitante<input type="search" placeholder="Buscar por nombre" value={filters.requester}
          onChange={(event) => updateFilter('requester', event.target.value)} /></label>
      </div>
      {hasFilters && <button className={ui.textAction} type="button"
        onClick={() => setQuery({ ...query, page: 1, filters: emptyFilters })}>Limpiar filtros</button>}
      <ResourceState loading={loading} error={error} retry={() => setRevision((value) => value + 1)} />
      {rows && <>
        <p className={styles.requestResultCount} role="status">{countLabel}</p>
        <div className={ui.panel}>
          <div className={tableStyles.scroll} role="region" aria-label="Tabla de solicitudes de afiliación" tabIndex={0}>
            <table className={`${tableStyles.table} ${styles.connectedRequestTable}`}>
              <thead><tr>
                <th scope="col">Solicitud</th><th scope="col">Rancho</th><th scope="col">Recibida</th>
                <th scope="col">Solicitante</th><th scope="col">Estado</th><th scope="col">Acción</th>
              </tr></thead>
              <tbody>
                {rows.map((request) => {
                  const href = requestHref(request.id, associationId)
                  const requestStatus = statuses.find((item) => item.value === request.status)?.singular ?? '—'
                  const ranch = request.ranch_name || 'Nombre no disponible'
                  return <tr key={request.id}>
                    <th scope="row"><a href={href}>{requestKind(request.kind)}</a></th>
                    <td>{ranch}</td>
                    <td><time dateTime={request.requested_at}>{requestDate(request.requested_at)}</time></td>
                    <td>{request.requested_by?.nombre || '—'}</td>
                    <td><span className={detailStyles.requestStatus} data-status={requestStatus}>{requestStatus}</span></td>
                    <td><a href={href} aria-label={`Ver ${requestKind(request.kind)} de ${ranch}`}>
                      {request.status === 'PENDING' ? 'Revisar' : 'Ver detalle'}</a></td>
                  </tr>
                })}
                {!rows.length && <tr><td className={tableStyles.empty} colSpan={6}>
                  <div><strong>No hay solicitudes para mostrar</strong><span>{hasFilters ? 'Cambia o limpia los filtros para ampliar la búsqueda.' : 'Este estado no tiene solicitudes.'}</span></div>
                </td></tr>}
              </tbody>
            </table>
          </div>
          <footer className={tableStyles.footer}>
            <p>{rows.length > 0 ? `${numberFormat.format(start + 1)}–${numberFormat.format(start + rows.length)} de ${countLabel}` : countLabel}</p>
            <nav className={`${tableStyles.pagination} ${styles.pagePagination}`} aria-label="Paginación de solicitudes">
              <select aria-label="Resultados por página" value={pageSize}
                onChange={(event) => setQuery({ ...query, page: 1, pageSize: Number(event.target.value) })}>
                {[5, 10, 25, 50].map((size) => <option value={size} key={size}>{size} por página</option>)}
              </select>
              <button type="button" disabled={currentPage <= 1} onClick={() => setQuery({ ...query, page: currentPage - 1 })}>Anterior</button>
              <span>{currentPage} de {pages}</span>
              <button type="button" disabled={currentPage >= pages} onClick={() => setQuery({ ...query, page: currentPage + 1 })}>Siguiente</button>
            </nav>
          </footer>
        </div>
      </>}
    </main>
  )
}

function SelectedRequest({ associationId, requestId }: { associationId: string; requestId: string }) {
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{ revision: number; request?: AffiliationRequest; error?: string; saved?: boolean }>()
  const loaded = state?.revision === revision ? state : undefined

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void findRequest(associationId, requestId, (path) => apiSession.request<AffiliationRequest[]>(path, { signal }), signal).then(
      (request) => { if (!signal.aborted) setState({ revision, request }) },
      (error: unknown) => {
        if (!signal.aborted) setState({ revision, error: error instanceof Error ? error.message : 'No se pudo consultar la solicitud.' })
      },
    )
    return () => controller.abort()
  }, [associationId, requestId, revision])

  const retry = () => setRevision((value) => value + 1)
  if (!loaded?.request) {
    return (
      <main className={ui.page} id="solicitud-detalle" tabIndex={-1}>
        <a href="#solicitudes">Volver a Solicitudes</a>
        <header className={ui.pageHeader}><h1>{loaded && !loaded.error ? 'Solicitud no disponible' : 'Detalle de solicitud'}</h1></header>
        <ResourceState loading={!loaded} error={loaded?.error} retry={retry} />
      </main>
    )
  }
  return <ConnectedRequestDetail key={`${loaded.request.id}:${loaded.request.version}`} associationId={associationId}
    request={loaded.request} refresh={retry} saved={loaded.saved}
    onResolved={(request) => setState({ revision, saved: true, request: { ...request, ranch_name: request.ranch_name ?? loaded.request?.ranch_name } })} />
}
