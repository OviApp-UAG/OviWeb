import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import ui from '../../components/ui/ui.module.css'
import styles from './RequestDetail.module.css'
import { formatDate } from '../../features/association/affiliations'
import type { AssociationRequest, RequestAction } from '../../features/association/requests'

const dateFormat = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium', timeZone: 'America/Mexico_City',
})
const timeFormat = new Intl.DateTimeFormat('es-MX', {
  timeStyle: 'short', timeZone: 'America/Mexico_City',
})

function RequestTime({ value }: { value: string }) {
  const date = new Date(value)
  return <time dateTime={value}>{dateFormat.format(date)} · {timeFormat.format(date)}</time>
}

const dialogTitles = {
  assign: 'Asignar responsable',
  approve: 'Aprobar solicitud',
  reject: 'Rechazar solicitud',
}

type RequestDetailProps = {
  request?: AssociationRequest
  currentUserId?: string
  reviewers?: readonly { id: string; name: string }[]
  onAction?: (action: RequestAction) => void
}

export function RequestDetail({ request, ...props }: RequestDetailProps) {
  if (!request) {
    return (
      <main className={ui.page} id="solicitud-detalle" tabIndex={-1}>
        <header className={ui.pageHeader}><h1>Solicitud no disponible</h1></header>
        <a href="#solicitudes">Volver a Solicitudes</a>
      </main>
    )
  }
  return <RequestDetailContent key={request.id} request={request} {...props} />
}

function RequestDetailContent({ request, reviewers = [], currentUserId, onAction }: RequestDetailProps & { request: AssociationRequest }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [mode, setMode] = useState<keyof typeof dialogTitles>()
  const [reason, setReason] = useState('')
  const [reviewerId, setReviewerId] = useState('')
  const { record, responsible, firstAttendedAt, resolution, evidence, originalRecordHref } = request
  const status = resolution?.result ?? 'Pendiente'
  const field = record?.field ?? request.type.name
  const canReview = Boolean(onAction && currentUserId && !resolution && responsible?.id === currentUserId)
  const canAssign = Boolean(onAction && !resolution && !responsible && reviewers.length > 0)

  useEffect(() => {
    if (mode && !dialog.current?.open) dialog.current?.showModal()
  }, [mode])

  function open(nextMode: keyof typeof dialogTitles) {
    setMode(nextMode)
    setReason('')
    setReviewerId(reviewers.find(({ id }) => id === currentUserId)?.id ?? reviewers[0]?.id ?? '')
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!onAction) return
    if (mode === 'assign' && canAssign) {
      onAction({ type: 'assign', reviewerId })
    } else if ((mode === 'approve' || mode === 'reject') && canReview && firstAttendedAt && reason.trim()) {
      onAction({ type: mode, reason })
    } else {
      return
    }
    dialog.current?.close()
  }

  return (
    <main className={ui.page} id="solicitud-detalle" tabIndex={-1}>
      <a className={styles.requestBack} href="#solicitudes">‹ Volver a Solicitudes</a>
      <header className={styles.requestPageHeading}>
        <div>
          <h1>Solicitud {request.reference}</h1>
          <p className={styles.requestPageSubject}>{request.title}</p>
          <p>{request.ranch.name}</p>
        </div>
        <span className={styles.requestStatus} data-status={status} role="status">{status}</span>
      </header>

      <dl className={styles.requestOverview}>
        <div><dt>Fecha de solicitud</dt><dd><RequestTime value={request.receivedAt} /></dd></div>
        <div><dt>Solicitante</dt><dd>{request.submittedBy}</dd></div>
        <div>
          <dt>Responsable asignado</dt>
          <dd aria-live="polite">{responsible?.name ?? 'Sin asignar'}</dd>
          {canAssign && <dd><button className={ui.textAction} type="button" onClick={() => open('assign')}>Asignar responsable</button></dd>}
        </div>
        <div><dt>Rancho</dt><dd>{request.ranch.name}</dd></div>
      </dl>

      <div className={styles.requestDetailGrid}>
        <div className={styles.requestDetailColumn}>
          <section className={`${ui.panel} ${styles.requestCard}`}>
            <h2>Cambio solicitado</h2>
            <div className={styles.requestComparisonScroll} role="region" aria-label="Comparación del cambio solicitado" tabIndex={0}>
              <table className={styles.requestDiff}>
                <thead><tr><th scope="col">Campo</th><th scope="col">Registro original</th><th scope="col">Propuesta</th></tr></thead>
                <tbody><tr><th scope="row">{field}</th><td><span>{request.original}</span></td><td><span>{request.proposed}</span></td></tr></tbody>
              </table>
            </div>
            <p className={styles.requestOriginalNote}>
              {status === 'Aprobada' ? 'La propuesta quedó aprobada.' : 'Se conserva el valor original mientras no se apruebe la solicitud.'}
            </p>
          </section>
          {record?.reason && (
            <section className={`${ui.panel} ${styles.requestCard}`}>
              <h2>Motivo de la corrección</h2>
              <p>{record.reason}</p>
              <p className={styles.requestMuted}>Motivo proporcionado por {request.submittedBy}.</p>
            </section>
          )}
          <section className={`${ui.panel} ${styles.requestCard}`}>
            <h2>Evidencia adjunta</h2>
            {evidence ? <div className={styles.requestEvidenceRow}>
              <p>{evidence.name}</p>
              {evidence.href && <a href={evidence.href}>Ver evidencia</a>}
            </div> : <p>No hay evidencia adjunta.</p>}
          </section>
        </div>

        <div className={styles.requestDetailColumn}>
          <section className={`${ui.panel} ${styles.requestCard}`}>
            <h2>Contexto del registro</h2>
            <dl className={styles.requestContext}>
              {record && (
                <>
                  <dt>Animal</dt><dd>{record.animal}</dd>
                  <dt>Madre</dt><dd>{record.mother ?? 'No compartida'}</dd>
                  <dt>Nacimiento</dt><dd>{record.birthDate ? <time dateTime={record.birthDate}>{formatDate(record.birthDate)}</time> : 'Sin registro'}</dd>
                </>
              )}
              <dt>Rancho</dt><dd>{request.ranch.name}</dd>
            </dl>
            {originalRecordHref && <a href={originalRecordHref}>Ver registro original</a>}
          </section>
          <section className={`${ui.panel} ${styles.requestCard}`}>
            <h2>Historial de la solicitud</h2>
            <ol className={styles.requestTimeline} aria-live="polite">
              <li><RequestTime value={request.receivedAt} /><p>{request.submittedBy} envió la solicitud.</p></li>
              {evidence?.attachedAt && <li><RequestTime value={evidence.attachedAt} /><p>Se adjuntó evidencia.</p></li>}
              {request.assignedAt && responsible && <li><RequestTime value={request.assignedAt} /><p>Solicitud asignada a {responsible.name}.</p></li>}
              {firstAttendedAt && <li><RequestTime value={firstAttendedAt} /><p>Primera atención registrada.</p></li>}
              {request.firstAttentionOverdue && <li className={styles.requestTimelineOverdue}><p>Primera atención vencida</p><p className={styles.requestMuted}>El trámite sigue pendiente.</p></li>}
              {resolution && <li><RequestTime value={resolution.occurredAt} /><p>{resolution.result} por {resolution.by}.</p><p className={styles.requestMuted}>{resolution.reason}</p></li>}
            </ol>
          </section>
        </div>
      </div>

      {!resolution && (
        <footer className={styles.requestDecision}>
          <div>
            <strong>Antes de resolver</strong>
            <p>Revisa el registro original, el cambio y la evidencia.</p>
            {canAssign && <p>Asigna un responsable para iniciar la atención.</p>}
            {responsible && !canReview && <p>{responsible.name} está a cargo de esta solicitud.</p>}
          </div>
          <div className={styles.requestDecisionButtons}>
            {canReview && !firstAttendedAt && (
              <button className={styles.requestPrimary} type="button" onClick={() => onAction?.({ type: 'attend' })}>Registrar primera atención</button>
            )}
            {canReview && firstAttendedAt && (
              <>
                <button className={styles.requestSecondary} type="button" onClick={() => open('reject')}>Rechazar solicitud</button>
                <button className={styles.requestPrimary} type="button" onClick={() => open('approve')}>Aprobar solicitud</button>
              </>
            )}
          </div>
        </footer>
      )}

      <dialog className={styles.requestDialog} ref={dialog} aria-labelledby="request-dialog-title" onClose={() => setMode(undefined)}>
        <h2 id="request-dialog-title">{mode && dialogTitles[mode]}</h2>
        {mode && (
          <form className={styles.requestResolution} onSubmit={submit}>
            {mode === 'assign' ? (
              <label>Responsable
                <select value={reviewerId} onChange={(event) => setReviewerId(event.target.value)}>
                  {reviewers.map(({ id, name }) => <option key={id} value={id}>{name}{id === currentUserId ? ' (yo)' : ''}</option>)}
                </select>
              </label>
            ) : (
              <label>Motivo de la resolución
                <textarea required maxLength={400} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
              </label>
            )}
            <div className={styles.requestDecisionButtons}>
              <button className={styles.requestSecondary} type="button" onClick={() => dialog.current?.close()}>Volver</button>
              <button className={styles.requestPrimary} type="submit" disabled={mode !== 'assign' && !reason.trim()}>{dialogTitles[mode]}</button>
            </div>
          </form>
        )}
      </dialog>
    </main>
  )
}
