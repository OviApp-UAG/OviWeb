import type { ReactNode } from 'react'
import type { RecentActivity } from '../../features/association/types'
import ui from '../ui/ui.module.css'
import styles from './ActivityPanel.module.css'

const activityFormat = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Mexico_City',
})

export function ActivityPanel({ activity, onReview, context, controls, status }: {
  activity?: readonly RecentActivity[]
  onReview?: (id: string) => void
  context?: string
  controls?: ReactNode
  status?: ReactNode
}) {
  const recent = activity?.toSorted((first, second) => Date.parse(second.occurredAt) - Date.parse(first.occurredAt)).slice(0, 4)

  return (
    <section className={`${ui.panel} ${styles.activity}`} id="actividad" tabIndex={-1} aria-labelledby="activity-title">
      <h2 id="activity-title">Actividad reciente</h2>
      <p>{context ?? 'Últimos movimientos de la asociación'}</p>
      {controls}
      {status ?? (recent?.length ? (
        <ul className={styles.activityList}>
          {recent.map(({ id, occurredAt, description, context, requestId, link }) => (
            <li key={id}>
              <time dateTime={occurredAt}>{activityFormat.format(new Date(occurredAt))}</time>
              <strong>{description}</strong>
              {context && <span>{context}</span>}
              {requestId && onReview && (
                <button className={ui.textAction} type="button" onClick={() => onReview(requestId)}>Ver solicitud</button>
              )}
              {link && <a href={link.href}>{link.label}</a>}
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.activityEmpty}>{activity ? 'No hay movimientos en este periodo.' : 'Actividad no disponible.'}</p>
      ))}
    </section>
  )
}
