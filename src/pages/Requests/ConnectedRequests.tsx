import { useEffect, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { requestHref } from '../../features/association/requests'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { ReviewNavigation } from '../Connected/ReviewNavigation'
import { ConnectedRequestDetail } from './ConnectedRequestDetail'
import { findRequest, requestDate, requestKind, requestsPath, statuses } from './affiliationRequests'
import type { AffiliationRequest, RequestStatus } from './affiliationRequests'
import styles from './RequestsPage.module.css'

type RanchName = { id: string; nombre: string; affiliation: { association_id: string } }
type InboxQuery = { status: RequestStatus; page: number; pageSize: number }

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
    requestId={requestId} canReadRanchNames={association.permissions.includes('affiliation.read_shared')} />
}

function AssociationRequests({ associationId, requestId, canReadRanchNames }: {
  associationId: string; requestId?: string; canReadRanchNames: boolean
}) {
  const session = useSession()
  const [query, setQuery] = useState<InboxQuery>({ status: 'PENDING', page: 1, pageSize: 25 })
  const names = useResource<RanchName[]>(canReadRanchNames
    ? `/associations/${encodeURIComponent(associationId)}/ranches/?page_size=100` : undefined)
  const ranchName = (id: string) =>
    session.user?.memberships.find((membership) => membership.scope_type === 'RANCH' && membership.scope_id === id)?.scope_name ??
    names.result?.data.find((ranch) => ranch.id === id && ranch.affiliation.association_id === associationId)?.nombre
  if (requestId) return <SelectedRequest key={requestId} associationId={associationId} requestId={requestId} ranchName={ranchName} />
  return <RequestInbox associationId={associationId} ranchName={ranchName} query={query} setQuery={setQuery} />
}

function RequestInbox({ associationId, ranchName, query, setQuery }: {
  associationId: string
  ranchName: (id: string) => string | undefined
  query: InboxQuery
  setQuery: (query: InboxQuery) => void
}) {
  const { status, page, pageSize } = query
  const [revision, setRevision] = useState(0)
  const requests = useResource<AffiliationRequest[]>(requestsPath(associationId, page, pageSize, status), revision)
  const rows = requests.result?.data.filter((request) => request.association_id === associationId).map((request) => ({
    id: request.id,
    cells: [
      <a key="title" href={requestHref(request.id, associationId)}>{requestKind(request.kind)}</a>,
      request.ranch_name || ranchName(request.ranch_id) || 'Nombre no disponible',
      <time key="time" dateTime={request.requested_at}>{requestDate(request.requested_at)}</time>,
      request.requested_by?.nombre || '—',
      statuses.find((item) => item.value === request.status)?.singular ?? '—',
      <a key="detail" href={requestHref(request.id, associationId)} aria-label={`Ver ${requestKind(request.kind)} de ${request.ranch_name || ranchName(request.ranch_id) || 'rancho sin nombre disponible'}`}>Ver detalle</a>,
    ],
  }))
  return (
    <main className={ui.page} id="solicitudes-lista" tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div><h1>Solicitudes</h1><p>Altas y bajas de afiliación de la asociación activa.</p></div>
      </header>
      <ReviewNavigation current="affiliations" associationId={associationId} />
      <div className={`${ui.tabs} ${styles.statusFilters}`} role="group" aria-label="Estado del trámite">
        {statuses.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={value === status}
            onClick={() => setQuery({ status: value, page: 1, pageSize })}>{label}</button>
        ))}
      </div>
      <ResourceState loading={requests.loading} error={requests.error} retry={() => setRevision((value) => value + 1)} />
      {rows && <>
        <div className={styles.pageControls}>
          <label>Resultados por página
            <select value={pageSize} onChange={(event) => setQuery({ status, page: 1, pageSize: Number(event.target.value) })}>
              {[5, 10, 25, 50].map((size) => <option value={size} key={size}>{size}</option>)}
            </select>
          </label>
        </div>
        <RanchTable label="Solicitudes de afiliación" columns={['Solicitud', 'Rancho', 'Fecha', 'Solicitante', 'Estado', 'Acción']} rows={rows} />
        <Pager pagination={requests.result?.meta.pagination} onPage={(next) => setQuery({ status, page: next, pageSize })} />
      </>}
    </main>
  )
}

function SelectedRequest({ associationId, requestId, ranchName }: {
  associationId: string; requestId: string; ranchName: (id: string) => string | undefined
}) {
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{ revision: number; request?: AffiliationRequest; error?: string }>()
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
    request={loaded.request} ranchName={ranchName(loaded.request.ranch_id)} refresh={retry}
    onResolved={(request) => setState({ revision, request })} />
}
