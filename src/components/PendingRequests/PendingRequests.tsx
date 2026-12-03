import { useState } from 'react'
import { RequestListTable } from '../RequestListTable/RequestListTable'
import tableStyles from '../RequestListTable/RequestListTable.module.css'
import ui from '../ui/ui.module.css'
import { optionsFor } from '../../features/association/requests'
import type { SummaryData } from '../../features/association/types'
import styles from './PendingRequests.module.css'

const numberFormat = new Intl.NumberFormat('es-MX')
const requestsPerPage = 5

type Assignment = 'all' | 'mine' | 'unassigned'

const assignments: readonly { value: Assignment; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'mine', label: 'Asignadas a mí' },
  { value: 'unassigned', label: 'Sin asignar' },
]

function availableValue(value: string, options: readonly (readonly [string, string])[]) {
  return options.some(([id]) => id === value) ? value : ''
}

export function PendingRequests({ data, onReview, showAssignment = true, preview = false }: {
  data?: Pick<SummaryData, 'pendingRequests' | 'currentUserId'>
  onReview?: (id: string) => void
  showAssignment?: boolean
  preview?: boolean
}) {
  const [assignment, setAssignment] = useState<Assignment>('all')
  const [type, setType] = useState('')
  const [ranch, setRanch] = useState('')
  const [responsible, setResponsible] = useState('')
  const [order, setOrder] = useState('')
  const [page, setPage] = useState(1)

  const requests = data?.pendingRequests ?? []
  const activeAssignment = assignment === 'mine' && !data?.currentUserId ? 'all' : assignment
  const types = optionsFor(requests, (request) => request.type)
  const ranches = optionsFor(requests, (request) => request.ranch)
  const assignees = optionsFor(requests, (request) => request.responsible)
  const activeType = availableValue(type, types)
  const activeRanch = availableValue(ranch, ranches)
  const activeResponsible = availableValue(responsible, assignees)
  const filtered = requests.filter((request) => (
    (!activeType || request.type.id === activeType) &&
    (!activeRanch || request.ranch.id === activeRanch) &&
    (!activeResponsible || request.responsible?.id === activeResponsible) &&
    (activeAssignment !== 'mine' || request.responsible?.id === data?.currentUserId) &&
    (activeAssignment !== 'unassigned' || !request.responsible)
  ))
  if (order) {
    const direction = order === 'oldest' ? 1 : -1
    filtered.sort((first, second) => direction * (Date.parse(first.receivedAt) - Date.parse(second.receivedAt)))
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / requestsPerPage))
  const currentPage = Math.min(page, totalPages)
  const start = (currentPage - 1) * requestsPerPage
  const visibleRequests = filtered.slice(start, start + requestsPerPage)
  const filters = [
    { label: 'Tipo', value: activeType, update: setType, options: types },
    { label: 'Rancho', value: activeRanch, update: setRanch, options: ranches },
    ...(showAssignment ? [{ label: 'Responsable', value: activeResponsible, update: setResponsible, options: assignees }] : []),
    { label: 'Antigüedad', value: order, update: setOrder, options: [['oldest', 'Más antiguas'], ['newest', 'Más recientes']] },
  ]
  const emptyHint = requests.length ? 'Cambia los filtros para ver otras solicitudes.' : 'No hay solicitudes pendientes para mostrar.'

  return (
    <section className={ui.panel} id="solicitudes" tabIndex={-1} aria-labelledby="requests-title">
      <header className={styles.header}>
        <h2 id="requests-title">Solicitudes por atender</h2>
        <p>{preview ? 'Vista previa de las bandejas de revisión' : 'Estado del trámite: Pendiente'}{data && ` · ${numberFormat.format(requests.length)} ${requests.length === 1 ? 'solicitud' : 'solicitudes'}`}</p>
        <div className={styles.filters} role="group" aria-label="Filtros de solicitudes">
          {filters.map(({ label, value, update, options }) => (
            <select
              key={label}
              aria-label={label}
              value={value}
              disabled={requests.length === 0 || options.length === 0}
              onChange={(event) => {
                update(event.target.value)
                setPage(1)
              }}
            >
              <option value="">{label}</option>
              {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          ))}
        </div>
        {showAssignment && <div className={ui.tabs} role="group" aria-label="Asignación">
          {assignments.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={activeAssignment === value}
              disabled={!data || (value === 'mine' && !data.currentUserId)}
              onClick={() => {
                setAssignment(value)
                setResponsible('')
                setPage(1)
              }}
            >
              {label}{value === 'all' && data && ` (${numberFormat.format(requests.length)})`}
            </button>
          ))}
        </div>}
      </header>

      <RequestListTable
        requests={visibleRequests} onReview={onReview} showAttention={showAssignment}
        emptyTitle={data ? 'No hay solicitudes por mostrar' : 'Solicitudes no disponibles'}
        emptyHint={data ? emptyHint : 'Aquí aparecerán las solicitudes pendientes de la asociación.'}
      />

      <footer className={tableStyles.footer}>
        <p aria-live="polite">{data && `Mostrando ${numberFormat.format(visibleRequests.length)} de ${numberFormat.format(filtered.length)} ${filtered.length === 1 ? 'solicitud' : 'solicitudes'}`}</p>
        <div className={tableStyles.pagination} role="group" aria-label="Paginación de solicitudes">
          <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Anterior</button>
          <span aria-live="polite">{filtered.length > 0 ? `${numberFormat.format(currentPage)} de ${numberFormat.format(totalPages)}` : '—'}</span>
          <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>Siguiente</button>
        </div>
      </footer>
    </section>
  )
}
