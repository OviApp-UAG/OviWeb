import type { SummaryData } from '../../features/association/types'
import styles from './SummaryMetrics.module.css'

const numberFormat = new Intl.NumberFormat('es-MX')

export function SummaryMetrics({ data }: { data?: SummaryData }) {
  const requests = data?.pendingRequests
  const overdue = requests?.filter((request) => request.firstAttentionOverdue).length
  const breakdown = new Map<string, { label: string; count: number }>()
  for (const { type } of requests ?? []) {
    const count = (breakdown.get(type.id)?.count ?? 0) + 1
    breakdown.set(type.id, { label: count === 1 ? type.name : type.pluralName, count })
  }

  return (
    <dl className={styles.summaryMetrics} aria-label="Indicadores del periodo">
      <div className={`${styles.metric} ${styles.metricRanches}`}>
        <dt>Ranchos con afiliación activa</dt>
        <dd>{data ? numberFormat.format(data.activeRanchCount) : '—'}</dd>
      </div>
      <div className={styles.metric}>
        <dt>Solicitudes pendientes</dt>
        <dd>{requests ? numberFormat.format(requests.length) : '—'}</dd>
        {breakdown.size > 0 && (
          <dd className={styles.metricNote}>{Array.from(breakdown.values(), ({ count, label }) => `${numberFormat.format(count)} ${label.toLocaleLowerCase('es-MX')}`).join(' · ')}</dd>
        )}
      </div>
      <div className={`${styles.metric} ${styles.metricOverdue}`}>
        <dt>Sin primera atención después de 3 días hábiles</dt>
        <dd>{overdue === undefined ? '—' : numberFormat.format(overdue)}</dd>
        <dd className={styles.metricNote}>El conteo forma parte del total de solicitudes pendientes.</dd>
      </div>
    </dl>
  )
}
