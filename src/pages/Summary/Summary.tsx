import { useState } from 'react'
import { getSummaryPeriod } from '../../features/association/period'
import { ActivityPanel } from '../../components/ActivityPanel/ActivityPanel'
import { PendingRequests } from '../../components/PendingRequests/PendingRequests'
import { SummaryMetrics } from '../../components/SummaryMetrics/SummaryMetrics'
import type { SummaryData } from '../../features/association/types'
import ui from '../../components/ui/ui.module.css'
import styles from './Summary.module.css'

const periodFormat = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' })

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
    <main className={ui.page} id="resumen" tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div>
          <h1>Resumen</h1>
          <p>{isDemo ? 'Asociación Ovina del Valle · Datos de demostración' : 'Solicitudes y expedientes de la asociación.'}</p>
        </div>
        <label className={styles.periodFilter}>
          Periodo
          <select value={period} onChange={(event) => setSelectedPeriod(event.target.value)}>
            {periods.map((value) => <option key={value} value={value}>{periodFormat.format(new Date(`${value}-01T00:00:00Z`))}</option>)}
          </select>
        </label>
      </header>
      <SummaryMetrics data={data} />
      <div className={styles.summaryGrid}>
        <PendingRequests key={period} data={data} onReview={onReview} />
        <ActivityPanel activity={data?.recentActivity} onReview={onReview} />
      </div>
    </main>
  )
}
