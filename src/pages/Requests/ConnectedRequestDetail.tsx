import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import { useSession } from '../../api/useSession'
import ui from '../../components/ui/ui.module.css'
import { archiveHref } from '../InstitutionalArchive/archive'
import styles from '../RequestDetail/RequestDetail.module.css'
import { confirmedAffiliationResolution, requestDate, requestDecision, requestKind, statuses } from './affiliationRequests'
import type { AffiliationRequest, AffiliationResolution, Decision } from './affiliationRequests'
import inboxStyles from './RequestsPage.module.css'

const sectionLabels: Readonly<Record<string, string>> = {
  IDENTIFICATION: 'Identificación', INVENTORY: 'Inventario', BIRTHS: 'Partos',
  FILIATION: 'Filiación', PROCEDURES: 'Trámites', HEALTH: 'Sanidad', FINANCE: 'Finanzas',
}

export function ConnectedRequestDetail({ associationId, request, refresh, onResolved, saved }: {
  associationId: string
  request: AffiliationRequest
  refresh: () => void
  onResolved: (request: AffiliationRequest) => void
  saved?: boolean
}) {
  const session = useSession()
  const interestedParty = session.user && (request.requested_by?.id === session.user.id ||
    session.user.memberships.some((membership) =>
      membership.scope_type === 'RANCH' && membership.scope_id === request.ranch_id && membership.profile === 'OWNER'))
  const canResolve = request.status === 'PENDING' && !interestedParty &&
    session.user?.memberships.some((membership) =>
      membership.scope_type === 'ASSOCIATION' && membership.scope_id === associationId &&
      Array.isArray(membership.permissions) && membership.permissions.includes('affiliation.resolve'))
  const status = statuses.find((item) => item.value === request.status)?.singular ?? '—'
  const canViewArchive = request.kind === 'WITHDRAWAL' && request.status === 'APPROVED' &&
    session.user?.memberships.some((membership) =>
      membership.scope_type === 'ASSOCIATION' && membership.scope_id === associationId &&
      Array.isArray(membership.permissions) && membership.permissions.includes('affiliation.read_frozen_archive'))
  const sections = request.proposed_changes.find((change) => change.field === 'shared_sections')?.value
  const sectionNames = Array.isArray(sections) ? sections.flatMap((item) =>
    typeof item === 'string' && Object.hasOwn(sectionLabels, item) ? [sectionLabels[item]] : []) : []
  const terms = request.proposed_changes.find((change) => change.field === 'terms_version')?.value
  const withdrawal = request.kind === 'WITHDRAWAL'
  const ranch = request.ranch_name || 'Rancho sin nombre disponible'

  return (
    <main className={ui.page} id="solicitud-detalle" tabIndex={-1}>
      <a className={styles.requestBack} href="#solicitudes">‹ Volver a Solicitudes</a>
      <header className={styles.requestPageHeading}>
        <div>
          <h1>{requestKind(request.kind)}</h1>
          <p>{ranch}</p>
        </div>
        <span className={styles.requestStatus} data-status={status} role="status">{status}</span>
      </header>
      {saved && <p role="status">Se registró la resolución de la solicitud.</p>}
      <dl className={styles.requestOverview}>
        <div><dt>Fecha de solicitud</dt><dd><time dateTime={request.requested_at}>{requestDate(request.requested_at)}</time></dd></div>
        <div><dt>Solicitante</dt><dd>{request.requested_by?.nombre || '—'}</dd></div>
        <div><dt>Rancho</dt><dd>{ranch}</dd></div>
        <div><dt>Afiliaciones</dt><dd><a href={withdrawal ? '#afiliaciones/bajas' : '#afiliaciones'}>
          {withdrawal ? 'Ver bandeja de bajas' : 'Ver bandeja de incorporaciones'}
        </a></dd></div>
      </dl>
      <div className={styles.requestDetailGrid}>
        <div className={styles.requestDetailColumn}>
          <section className={`${ui.panel} ${styles.requestCard}`}>
            <h2>Datos de la solicitud</h2>
            <p>{withdrawal ? 'Terminar la afiliación del rancho con la asociación.' : 'Afiliar el rancho a la asociación.'}</p>
            {withdrawal && request.status === 'PENDING' && <div className={styles.requestNotice}>
              <h3>Plazo de salida</h3>
              <p>La baja se hace efectiva al confirmarse o al concluir el plazo de cinco días hábiles. La fecha límite exacta no está disponible.</p>
              <p>Al hacerse efectiva la baja, los trámites pendientes se cierran o se remiten al rancho según corresponda.</p>
            </div>}
            {sectionNames.length > 0 && <div className={styles.requestSections}>
              <h3>Información solicitada</h3>
              <ul>{sectionNames.map((name) => <li key={name}>{name}</li>)}</ul>
            </div>}
            {typeof terms === 'string' && !withdrawal && <p>Versión de las condiciones registradas al solicitar la afiliación: {terms}</p>}
            {request.motivo && <p>Motivo: {request.motivo}</p>}
          </section>
          {canViewArchive && (
            <section className={`${ui.panel} ${styles.requestCard}`}>
              <h2>Expediente de afiliación</h2>
              <p><a href={archiveHref(associationId, request.resource_id)}>Consultar expediente histórico</a></p>
            </section>
          )}
        </div>
        <div className={styles.requestDetailColumn}>
          <section className={`${ui.panel} ${styles.requestCard}`}>
            <h2>Historial de atención</h2>
            <ol className={styles.requestTimeline}>
              <li>
                <time dateTime={request.requested_at}>{requestDate(request.requested_at)}</time>
                <p>Solicitud recibida{request.requested_by?.nombre ? ` de ${request.requested_by.nombre}` : ''}.</p>
              </li>
              {request.status !== 'PENDING' && <li>
                {request.resolved_at && <time dateTime={request.resolved_at}>{requestDate(request.resolved_at)}</time>}
                <p>{status}{request.resolved_by?.nombre ? ` por ${request.resolved_by.nombre}` : ''}.</p>
                {request.resolution_reason && <p className={styles.requestMuted}>{request.resolution_reason}</p>}
              </li>}
            </ol>
          </section>
        </div>
      </div>
      {request.status === 'PENDING' && interestedParty && <p className={styles.requestDecision}>La resolución corresponde a un integrante autorizado que no sea solicitante ni dueño del rancho.</p>}
      {canResolve && <ResolveForm request={request} associationId={associationId} refresh={refresh} onResolved={onResolved} />}
    </main>
  )
}

function ResolveForm({ request, associationId, refresh, onResolved }: {
  request: AffiliationRequest
  associationId: string
  refresh: () => void
  onResolved: (request: AffiliationRequest) => void
}) {
  const withdrawal = request.kind === 'WITHDRAWAL'
  const [decision, setDecision] = useState<Decision | ''>(withdrawal ? 'APPROVE' : '')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [mustRefresh, setMustRefresh] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const attempt = useRef<ReturnType<typeof requestDecision> | undefined>(undefined)
  const reasonLength = [...reason.trim()].length
  const ready = Boolean(decision) && reasonLength >= 10 && reasonLength <= 1000

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || mustRefresh || !decision || !ready) return
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      const { path, body } = attempt.current ??= requestDecision(associationId, request, decision, reason, crypto.randomUUID())
      const result = await apiSession.request<AffiliationResolution>(path, { method: 'POST', body })
      const resolved = confirmedAffiliationResolution(result, request, decision, body.operation_id)
      if (!resolved) throw new ApiError(502, 'No se pudo comprobar la resolución.')
      onResolved(resolved)
    } catch (cause) {
      const uncertain = cause instanceof ApiError && (cause.status === 0 || cause.status >= 500)
      if (!uncertain) attempt.current = undefined
      setRetrying(uncertain)
      setMustRefresh(cause instanceof ApiError && [403, 404, 409].includes(cause.status))
      setError(cause instanceof Error ? cause.message : 'No se pudo resolver la solicitud.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return (
    <section className={`${ui.panel} ${styles.requestCard} ${styles.connectedResolution}`}>
      <h2>{withdrawal ? 'Confirmar baja' : 'Resolver solicitud'}</h2>
      <form className={inboxStyles.resolutionForm} onSubmit={submit}>
        {!withdrawal && <label>Decisión
          <select value={decision} required disabled={busy || retrying || mustRefresh} onChange={(event) => setDecision(event.target.value as Decision | '')}>
            <option value="">Selecciona una decisión</option><option value="APPROVE">Aprobar</option><option value="REJECT">Rechazar</option>
          </select>
        </label>}
        <label>Motivo de la resolución (de 10 a 1000 caracteres)
          <textarea value={reason} required rows={4}
            disabled={busy || retrying || mustRefresh} onChange={(event) => setReason(event.target.value)} />
        </label>
        {error && <p role="alert">{error}</p>}
        {mustRefresh ? <button type="button" onClick={refresh}>Actualizar solicitud</button> :
          <button type="submit" disabled={busy || !ready}>
            {busy ? 'Guardando…' : retrying ? 'Reintentar la misma resolución' : withdrawal ? 'Confirmar baja' : 'Guardar resolución'}
          </button>}
        {retrying && !busy && <button type="button" onClick={refresh}>Volver a consultar</button>}
      </form>
    </section>
  )
}
