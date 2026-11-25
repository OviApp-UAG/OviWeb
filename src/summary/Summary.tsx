import { useState } from 'react'
import { getSummaryPeriod } from './period'
import { RequestsTable } from './RequestsTable'
import type { RecentActivity, SummaryData } from './types'

const locale = 'es-MX'
const timeZone = 'America/Mexico_City'
const numberFormat = new Intl.NumberFormat(locale)
const periodFormat = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })
const activityFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone })

function SummaryMetrics({ data }: { data?: SummaryData }) {
  const requests = data?.pendingRequests
  const overdue = requests?.filter((request) => request.firstAttentionOverdue).length
  const breakdown = new Map<string, { label: string; count: number }>()
  for (const { type } of requests ?? []) {
    const count = (breakdown.get(type.id)?.count ?? 0) + 1
    breakdown.set(type.id, { label: count === 1 ? type.name : type.pluralName, count })
  }

  return (
    <dl className="summary-metrics" aria-label="Indicadores del periodo">
      <div className="metric metric--ranches">
        <dt>Ranchos con afiliación activa</dt>
        <dd>{data ? numberFormat.format(data.activeRanchCount) : '—'}</dd>
      </div>
      <div className="metric metric--pending">
        <dt>Solicitudes pendientes</dt>
        <dd>{requests ? numberFormat.format(requests.length) : '—'}</dd>
        {breakdown.size > 0 && (
          <dd className="metric-note">{Array.from(breakdown.values(), ({ count, label }) => `${numberFormat.format(count)} ${label.toLocaleLowerCase(locale)}`).join(' · ')}</dd>
        )}
      </div>
      <div className="metric metric--overdue">
        <dt>Sin primera atención después de 3 días hábiles</dt>
        <dd>{overdue === undefined ? '—' : numberFormat.format(overdue)}</dd>
        <dd className="metric-note">El conteo forma parte del total de solicitudes pendientes.</dd>
      </div>
    </dl>
  )
}

function ActivityPanel({ activity, onReview }: { activity?: readonly RecentActivity[]; onReview?: (id: string) => void }) {
  const recent = activity?.toSorted((first, second) => Date.parse(second.occurredAt) - Date.parse(first.occurredAt)).slice(0, 4)

  return (
    <div className="summary-aside">
      <section className="panel activity" id="actividad" tabIndex={-1} aria-labelledby="activity-title">
        <h2 id="activity-title">Actividad reciente</h2>
        <p>Últimos movimientos de la asociación</p>
        {recent?.length ? (
          <ul className="activity-list">
            {recent.map(({ id, occurredAt, description, context, requestId, link }) => (
              <li key={id}>
                <time dateTime={occurredAt}>{activityFormat.format(new Date(occurredAt))}</time>
                <strong>{description}</strong>
                {context && <span>{context}</span>}
                {requestId && onReview && (
                  <button className="text-action" type="button" onClick={() => onReview(requestId)}>Ver solicitud</button>
                )}
                {link && <a href={link.href}>{link.label}</a>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="activity-empty">{activity ? 'No hay movimientos en este periodo.' : 'Actividad no disponible.'}</p>
        )}
      </section>
      <section className="attention-guide" aria-labelledby="guide-title">
        <h2 id="guide-title">Cómo leer la atención</h2>
        <p>«Primera atención vencida» indica una demora en la atención inicial. El trámite sigue pendiente.</p>
      </section>
    </div>
  )
}

export function Summary({ dataByPeriod, isDemo = false, onReview }: {
  dataByPeriod?: Readonly<Record<string, SummaryData>>
  isDemo?: boolean
  onReview?: (id: string) => void
}) {
  const [currentPeriod] = useState(getSummaryPeriod)
  const [selectedPeriod, setSelectedPeriod] = useState<string>()
  const periods = [...new Set([currentPeriod, ...Object.keys(dataByPeriod ?? {})])].sort().reverse()
  const period = selectedPeriod && periods.includes(selectedPeriod) ? selectedPeriod : currentPeriod
  const data = dataByPeriod?.[period]

  return (
    <main className="summary" id="resumen" tabIndex={-1}>
      <header className="summary-header">
        <div>
          <h1>Resumen</h1>
          <p>{isDemo ? 'Asociación Ovina del Valle · Datos de demostración' : 'Solicitudes y expedientes de la asociación.'}</p>
        </div>
        <label className="period-filter">
          Periodo
          <select value={period} onChange={(event) => setSelectedPeriod(event.target.value)}>
            {periods.map((value) => <option key={value} value={value}>{periodFormat.format(new Date(`${value}-01T00:00:00Z`))}</option>)}
          </select>
        </label>
      </header>
      <SummaryMetrics data={data} />
      <div className="summary-grid">
        <RequestsTable key={period} data={data} onReview={onReview} />
        <ActivityPanel activity={data?.recentActivity} onReview={onReview} />
      </div>
    </main>
  )
}
