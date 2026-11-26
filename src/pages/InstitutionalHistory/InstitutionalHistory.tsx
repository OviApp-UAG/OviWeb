import { useState } from 'react'
import { InstitutionalMovementCard } from '../../components/InstitutionalMovementCard/InstitutionalMovementCard'
import ui from '../../components/ui/ui.module.css'
import type { InstitutionalMovement } from '../../features/association/history'
import { getSummaryPeriod } from '../../features/association/period'
import styles from './InstitutionalHistory.module.css'

const monthFormat = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const pageSize = 4

function sortedOptions(options: [string, string][]) {
  return [...new Map(options)].sort(([, first], [, second]) => first.localeCompare(second, 'es-MX'))
}

function actorKey({ actor }: InstitutionalMovement) {
  return actor.id ? `id:${actor.id}` : `name:${actor.name}`
}

export function InstitutionalHistory({ movements, initialPeriod }: { movements: readonly InstitutionalMovement[]; initialPeriod: string }) {
  const [period, setPeriod] = useState(initialPeriod)
  const [ranch, setRanch] = useState('')
  const [action, setAction] = useState('')
  const [actor, setActor] = useState('')
  const [page, setPage] = useState(1)
  const periods = [...new Set([initialPeriod, ...movements.map(({ occurredAt }) => getSummaryPeriod(new Date(occurredAt)))])].sort().reverse()
  const filters = [
    { label: 'Periodo', empty: 'Todos los periodos', value: period, set: setPeriod,
      options: periods.map((value) => [value, monthFormat.format(new Date(`${value}-01T00:00:00Z`))]) },
    { label: 'Rancho', empty: 'Todos los ranchos', value: ranch, set: setRanch,
      options: sortedOptions(movements.flatMap(({ ranches }) => ranches.map(({ id, name }) => [id, name]))) },
    { label: 'Tipo de acción', empty: 'Todas las acciones', value: action, set: setAction,
      options: sortedOptions(movements.map(({ action }) => [action, action])) },
    { label: 'Responsable', empty: 'Todas las personas', value: actor, set: setActor,
      options: sortedOptions(movements.map((movement) => [actorKey(movement), movement.actor.name])) },
  ]
  const matches = movements.filter((movement) => (
    (!period || getSummaryPeriod(new Date(movement.occurredAt)) === period) &&
    (!ranch || movement.ranches.some(({ id }) => id === ranch)) &&
    (!action || movement.action === action) &&
    (!actor || actorKey(movement) === actor)
  )).sort((first, second) => Date.parse(second.occurredAt) - Date.parse(first.occurredAt) || first.id.localeCompare(second.id))
  const totalPages = Math.ceil(matches.length / pageSize)
  const currentPage = Math.min(page, totalPages || 1)
  const start = (currentPage - 1) * pageSize
  const visible = matches.slice(start, start + pageSize)

  return (
    <main className={ui.page} id="historial" tabIndex={-1}>
      <header className={`${ui.pageHeader} ${styles.pageHeader}`}>
        <div>
          <h1>Historial institucional</h1>
          <p>Consulta las acciones y decisiones registradas en la asociación.</p>
        </div>
      </header>
      <div className={styles.search} role="group" aria-label="Filtros del historial">
        <div className={styles.filters}>
          {filters.map(({ label, empty, value, set, options }) => (
            <label key={label}>{label}
              <select value={value} onChange={(event) => {
                set(event.target.value)
                setPage(1)
              }}>
                <option value="">{empty}</option>
                {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              </select>
            </label>
          ))}
        </div>
        <button type="button" className={styles.reset} disabled={!period && !ranch && !action && !actor} onClick={() => {
          setPeriod('')
          setRanch('')
          setAction('')
          setActor('')
          setPage(1)
        }}>Limpiar filtros</button>
      </div>
      <section aria-labelledby="history-results" className={styles.results}>
        <div className={styles.heading}>
          <h2 id="history-results">Movimientos registrados</h2>
          <span className={styles.count} role="status">{matches.length} {matches.length === 1 ? 'movimiento' : 'movimientos'}</span>
        </div>
        {visible.length ? (
          <div className={styles.ledger}>
            <div className={styles.columns} aria-hidden="true">
              <span>Movimiento</span>
              <span>Fecha y hora</span>
              <span>Referencia institucional</span>
              <span>Acción</span>
            </div>
            <ol className={styles.list}>
              {visible.map((movement) => <li key={movement.id}><InstitutionalMovementCard movement={movement} /></li>)}
            </ol>
            <footer className={styles.footer}>
              <p aria-live="polite">Mostrando {start + 1}–{start + visible.length} de {matches.length} movimientos</p>
              {totalPages > 1 && <div role="group" aria-label="Paginación del historial" className={styles.pagination}>
                <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Anterior</button>
                <strong>{currentPage} de {totalPages}</strong>
                <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>Siguiente <span aria-hidden="true">→</span></button>
              </div>}
            </footer>
          </div>
        ) : <div className={styles.empty}>
          <strong>Sin movimientos</strong>
          <p>No hay resultados para los filtros seleccionados.</p>
        </div>}
      </section>
    </main>
  )
}
