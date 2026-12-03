import { useId, useRef } from 'react'
import { formatDateTime } from '../../features/association/affiliations'
import type { InstitutionalMovement } from '../../features/association/history'
import { requestHref } from '../../features/association/requests'
import styles from './InstitutionalMovementCard.module.css'

export function InstitutionalMovementCard({ movement }: { movement: InstitutionalMovement }) {
  const details = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const { action, actor, occurredAt, ranches, reference, description, reason, requestId, changes } = movement
  const validDate = Number.isFinite(Date.parse(occurredAt))
  const recordedAt = validDate ? formatDateTime(occurredAt) : '—'
  const ranchNames = ranches.map(({ name }) => name).join(', ')
  const requestAction = reason ? 'Ver resolución' : 'Ver solicitud'

  return (
    <article className={styles.card}>
      <div className={styles.heading}>
        <h3>{action}</h3>
        <p className={styles.context}>
          <span>{actor.name}</span>
          {reason && <span className={styles.reason}>Motivo: {reason}</span>}
        </p>
      </div>
      <time className={styles.time} dateTime={validDate ? occurredAt : undefined}>{recordedAt}</time>
      <div className={styles.reference}>
        {ranchNames && <span className={styles.ranchNames} title={ranchNames}>{ranchNames}</span>}
        <span className={ranchNames ? styles.referenceCode : undefined}>{reference}</span>
      </div>
      <div className={styles.actions}>
        {requestId ? (
          <a href={requestHref(requestId)} aria-label={`${requestAction} · ${reference}`}>
            {requestAction}
          </a>
        ) : (
          <button type="button" aria-haspopup="dialog" onClick={() => details.current?.showModal()}>
            Ver movimiento
          </button>
        )}
      </div>
      {!requestId && <dialog className={styles.details} ref={details} aria-labelledby={titleId}>
        <h3 id={titleId}>{action}</h3>
        <p className={styles.dialogMeta}>{actor.name} · <time dateTime={validDate ? occurredAt : undefined}>{recordedAt}</time></p>
        {ranchNames && <p className={styles.dialogScope}>{ranchNames}</p>}
        {description && <p>{description}</p>}
        {reason && <div className={styles.dialogReason}><strong>Motivo</strong><p>{reason}</p></div>}
        {changes?.length ? <dl>
          {changes.map(({ field, before, after }, index) => (
            <div key={`${field}:${index}`}><dt>{field}</dt><dd>Anterior: {before}</dd><dd>Nuevo: {after}</dd></div>
          ))}
        </dl> : null}
        <form method="dialog"><button type="submit">Cerrar</button></form>
      </dialog>}
    </article>
  )
}
