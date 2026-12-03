import type { AssociationRequest } from '../../features/association/requests'
import { requestHref } from '../../features/association/requests'
import type { PendingRequest } from '../../features/association/types'
import ui from '../ui/ui.module.css'
import styles from './RequestListTable.module.css'

const locale = 'es-MX'
const dateFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' })
const fullDateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'America/Mexico_City' })

const attentionLabels = {
  overdue: 'Primera atención vencida',
  reviewing: 'En revisión',
  assigned: 'Asignada',
  unassigned: 'Sin asignar',
}

const attentionClass = {
  overdue: 'attentionBadgeOverdue',
  reviewing: 'attentionBadgeReviewing',
  assigned: 'attentionBadgeAssigned',
  unassigned: 'attentionBadgeUnassigned',
} as const

function getAttentionStatus(request: PendingRequest): keyof typeof attentionLabels {
  if (request.firstAttentionOverdue) return 'overdue'
  if (request.firstAttendedAt) return 'reviewing'
  return request.responsible ? 'assigned' : 'unassigned'
}

type TableRequest = PendingRequest & Pick<AssociationRequest, 'resolution'>

function RequestRow({ request, onReview, linked, showAttention }: {
  request: TableRequest; onReview?: (id: string) => void; linked: boolean; showAttention: boolean
}) {
  const attention = getAttentionStatus(request)
  const action = request.resolution ? 'Ver detalle' : 'Revisar'
  const reviewLabel = [`${action}: ${request.title}`, request.reference].filter(Boolean).join(', ')
  const href = request.href ?? (linked ? requestHref(request.id) : undefined)
  const date = linked ? fullDateFormat : dateFormat

  return (
    <tr>
      <th scope="row">{linked && href ? <a href={href}>{request.title}</a> : request.title}{request.reference && <small>{request.reference}</small>}</th>
      <td>{request.ranch.name}</td>
      <td>{request.type.name}</td>
      <td className={styles.date}><time dateTime={request.receivedAt}>{date.format(new Date(request.receivedAt))}</time></td>
      {showAttention && <><td>{request.responsible?.name ?? 'Sin asignar'}</td>
      <td>
        {request.resolution ? 'Cerrada' : <span className={`${styles.attentionBadge} ${styles[attentionClass[attention]]}`}>{attentionLabels[attention]}</span>}
      </td></>}
      <td className={styles.action}>
        {onReview ? (
          <button className={ui.textAction} type="button" aria-label={reviewLabel} onClick={() => onReview(request.id)}>{action}</button>
        ) : href ? <a href={href} aria-label={reviewLabel}>{action}</a> : '-'}
      </td>
    </tr>
  )
}

export function RequestListTable({ requests, onReview, linked = false, showAttention = true, emptyTitle, emptyHint }: {
  requests: readonly TableRequest[]
  onReview?: (id: string) => void
  linked?: boolean
  showAttention?: boolean
  emptyTitle: string
  emptyHint: string
}) {
  return (
    <div className={styles.scroll} role="region" aria-label="Tabla de solicitudes" tabIndex={0}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Solicitud</th>
            <th scope="col">Rancho</th>
            <th scope="col">Tipo</th>
            <th scope="col" className={styles.date}>Recibida</th>
            {showAttention && <><th scope="col">Responsable</th><th scope="col">Estado</th></>}
            <th scope="col" className={styles.action}>Acción</th>
          </tr>
        </thead>
        <tbody>
          {requests.map((request) => <RequestRow key={request.id} request={request} onReview={onReview} linked={linked} showAttention={showAttention} />)}
          {requests.length === 0 && (
            <tr><td className={styles.empty} colSpan={showAttention ? 7 : 5}>
              <div><strong>{emptyTitle}</strong><span>{emptyHint}</span></div>
            </td></tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

