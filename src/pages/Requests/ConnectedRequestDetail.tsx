import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import { useSession } from '../../api/useSession'
import ui from '../../components/ui/ui.module.css'
import { ReviewEvidenceNotice } from '../Connected/ReviewEvidenceNotice'
import { archiveHref } from '../InstitutionalArchive/archive'
import styles from '../RequestDetail/RequestDetail.module.css'
import { requestDate, requestDecision, requestKind, statuses } from './affiliationRequests'
import type { AffiliationRequest, Decision } from './affiliationRequests'
import inboxStyles from './RequestsPage.module.css'

const sectionLabels: Readonly<Record<string, string>> = {
  IDENTIFICATION: 'Identificación', INVENTORY: 'Inventario', BIRTHS: 'Partos',
  FILIATION: 'Filiación', PROCEDURES: 'Trámites', HEALTH: 'Sanidad', FINANCE: 'Finanzas',
}

export function ConnectedRequestDetail({ associationId, request, ranchName, refresh, onResolved }: {
  associationId: string
  request: AffiliationRequest
  ranchName?: string
  refresh: () => void
  onResolved: (request: AffiliationRequest) => void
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
  const terms = request.proposed_changes.find((change) => change.field === 'terms_version')?.value

  return (
    <main className={ui.page} id="solicitud-detalle" tabIndex={-1}>
      <a className={styles.requestBack} href="#solicitudes">Volver a Solicitudes</a>
      {' · '}<a className={styles.requestBack} href={request.kind === 'WITHDRAWAL' ? '#afiliaciones/bajas' : '#afiliaciones'}>
        {request.kind === 'WITHDRAWAL' ? 'Ver bandeja de bajas' : 'Ver bandeja de incorporaciones'}
      </a>
      <header className={styles.requestPageHeading}>
        <div>
          <h1>{requestKind(request.kind)}</h1>
          <p className={styles.requestPageSubject}>{request.ranch_name || ranchName || 'Rancho sin nombre disponible'}</p>
        </div>
        <span className={styles.requestStatus} data-status={status} role="status">{status}</span>
      </header>
      <dl className={styles.requestOverview}>
        <div><dt>Fecha de solicitud</dt><dd><time dateTime={request.requested_at}>{requestDate(request.requested_at)}</time></dd></div>
        <div><dt>Solicitante</dt><dd>{request.requested_by?.nombre || '—'}</dd></div>
      </dl>
      <div className={styles.requestDetailGrid}>
        <div className={styles.requestDetailColumn}>
          <section className={`${ui.panel} ${styles.requestCard}`}>
            <h2>Cambio solicitado</h2>
            <p>{request.kind === 'WITHDRAWAL' ? 'Terminar la afiliación del rancho con la asociación.' : 'Afiliar el rancho a la asociación.'}</p>
            {request.kind === 'WITHDRAWAL' && request.status === 'PENDING' && <>
              <p>La baja se hace efectiva al confirmarse o al cumplirse cinco días hábiles desde su recepción.</p>
              {request.withdrawal_due_at && <p>Fecha límite: <time dateTime={request.withdrawal_due_at}>{requestDate(request.withdrawal_due_at)}</time></p>}
            </>}
            {Array.isArray(sections) && sections.length > 0 && (
              <p>Secciones solicitadas: {sections.filter((item): item is string => typeof item === 'string').map((item) => sectionLabels[item] ?? item).join(', ')}.</p>
            )}
            {typeof terms === 'string' && request.kind === 'AFFILIATION' && <p>Versión de las condiciones registradas al solicitar la afiliación: {terms}</p>}
            {request.motivo && <p>Motivo: {request.motivo}</p>}
            {Boolean(request.evidence_ids?.length) && <>
              <h3>Evidencia</h3>
              <ul>{request.evidence_ids?.map((id, index) =>
                <li key={id}><ReviewEvidenceNotice id={id} position={index + 1} /></li>)}</ul>
            </>}
          </section>
          {request.status !== 'PENDING' && (
            <section className={`${ui.panel} ${styles.requestCard}`}>
              <h2>Resolución</h2>
              {request.resolved_at && <p><time dateTime={request.resolved_at}>{requestDate(request.resolved_at)}</time></p>}
              {request.resolved_by?.nombre && <p>Resolución registrada por {request.resolved_by.nombre}.</p>}
              {request.resolution_reason && <p>{request.resolution_reason}</p>}
              {canViewArchive && <a href={archiveHref(associationId, request.resource_id)}>Consultar expediente histórico</a>}
            </section>
          )}
        </div>
        {request.status === 'PENDING' && interestedParty && <p>La resolución corresponde a un integrante autorizado que no sea solicitante ni dueño del rancho.</p>}
        {canResolve && <ResolveForm request={request} associationId={associationId} refresh={refresh} onResolved={onResolved} />}
      </div>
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || mustRefresh || !decision || reason.trim().length < 10) return
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      const { path, body } = attempt.current ??= requestDecision(associationId, request, decision, reason, crypto.randomUUID())
      const { data } = await apiSession.request<{ request: AffiliationRequest }>(path, { method: 'POST', body })
      const resolved = data?.request
      if (resolved?.id !== request.id || resolved.association_id !== associationId || resolved.status === 'PENDING') {
        throw new ApiError(502, 'No se pudo comprobar la resolución. Vuelve a consultar antes de continuar.')
      }
      onResolved(resolved)
    } catch (cause) {
      const uncertain = cause instanceof ApiError && (cause.status === 0 || cause.status >= 500)
      if (!uncertain) attempt.current = undefined
      setRetrying(uncertain)
      setMustRefresh(cause instanceof ApiError && cause.status === 409)
      setError(cause instanceof Error ? cause.message : 'No se pudo resolver la solicitud.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return (
    <section className={`${ui.panel} ${styles.requestCard}`}>
      <h2>{withdrawal ? 'Confirmar baja' : 'Resolver solicitud'}</h2>
      <form className={inboxStyles.resolutionForm} onSubmit={submit}>
        {!withdrawal && <label>Decisión
          <select value={decision} required disabled={busy || retrying || mustRefresh} onChange={(event) => setDecision(event.target.value as Decision | '')}>
            <option value="">Selecciona una decisión</option><option value="APPROVE">Aprobar</option><option value="REJECT">Rechazar</option>
          </select>
        </label>}
        <label>Motivo de la resolución
          <textarea value={reason} minLength={10} maxLength={1000} required rows={4}
            disabled={busy || retrying || mustRefresh} onChange={(event) => setReason(event.target.value)} />
        </label>
        {error && <p role="alert">{error}</p>}
        {mustRefresh ? <button type="button" onClick={refresh}>Actualizar solicitud</button> :
          <button type="submit" disabled={busy || !decision || reason.trim().length < 10}>
            {busy ? 'Guardando…' : retrying ? 'Reintentar la misma resolución' : withdrawal ? 'Confirmar baja' : 'Guardar resolución'}
          </button>}
      </form>
    </section>
  )
}
