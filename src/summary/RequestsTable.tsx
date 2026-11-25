import { useState } from 'react'
import type { PendingRequest, SummaryData } from './types'

const locale = 'es-MX'
const numberFormat = new Intl.NumberFormat(locale)
const dateFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' })
const requestsPerPage = 5

type Assignment = 'all' | 'mine' | 'unassigned'

const assignments: readonly { value: Assignment; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'mine', label: 'Asignadas a mí' },
  { value: 'unassigned', label: 'Sin asignar' },
]

function optionsFor(items: readonly PendingRequest[], select: (item: PendingRequest) => { id: string; name: string } | undefined) {
  const options = new Map<string, string>()
  for (const item of items) {
    const option = select(item)
    if (option) options.set(option.id, option.name)
  }
  return [...options].sort(([, first], [, second]) => first.localeCompare(second, locale))
}

function availableValue(value: string, options: readonly (readonly [string, string])[]) {
  return options.some(([id]) => id === value) ? value : ''
}

function RequestRow({ request, onReview }: { request: PendingRequest; onReview?: (id: string) => void }) {
  const attention = request.firstAttendedAt ? 'En revisión' : request.responsible ? 'Asignada' : 'Sin asignar'
  const reviewLabel = `Revisar ${request.title}, ${request.reference}`

  return (
    <tr>
      <th scope="row">{request.title}<small>{request.reference}</small></th>
      <td>{request.ranch.name}</td>
      <td>{request.type.name}</td>
      <td><time dateTime={request.receivedAt}>{dateFormat.format(new Date(request.receivedAt))}</time></td>
      <td>{request.responsible?.name ?? 'Sin asignar'}</td>
      <td>
        {request.firstAttentionOverdue ? (
          <>
            <span className="attention-badge attention-badge--overdue">Primera atención vencida</span>
            <small>{attention}</small>
          </>
        ) : request.responsible ? (
          attention
        ) : (
          <span className="attention-badge attention-badge--unassigned">{attention}</span>
        )}
      </td>
      <td>
        {onReview ? (
          <button className="text-action" type="button" aria-label={reviewLabel} onClick={() => onReview(request.id)}>Revisar</button>
        ) : request.href ? <a href={request.href} aria-label={reviewLabel}>Revisar</a> : '—'}
      </td>
    </tr>
  )
}

export function RequestsTable({ data, onReview }: { data?: SummaryData; onReview?: (id: string) => void }) {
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
    { label: 'Responsable', value: activeResponsible, update: setResponsible, options: assignees },
    { label: 'Antigüedad', value: order, update: setOrder, options: [['oldest', 'Más antiguas'], ['newest', 'Más recientes']] },
  ]
  const emptyHint = requests.length ? 'Cambia los filtros para ver otras solicitudes.' : 'Este periodo no tiene solicitudes pendientes.'

  return (
    <section className="panel requests" id="solicitudes" tabIndex={-1} aria-labelledby="requests-title">
      <header className="requests-header">
        <h2 id="requests-title">Solicitudes por atender</h2>
        <p>Estado del trámite: Pendiente{data && ` · ${numberFormat.format(requests.length)} ${requests.length === 1 ? 'solicitud' : 'solicitudes'}`}</p>
        <div className="request-filters" role="group" aria-label="Filtros de solicitudes">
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
        <div className="assignment-filters" role="group" aria-label="Asignación">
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
        </div>
      </header>

      <div className="request-table-scroll" role="region" aria-label="Tabla de solicitudes pendientes" tabIndex={0}>
        <table className="request-table">
          <thead>
            <tr>
              <th scope="col">Solicitud</th>
              <th scope="col">Rancho</th>
              <th scope="col">Tipo</th>
              <th scope="col">Recibida</th>
              <th scope="col">Responsable</th>
              <th scope="col">Estado de atención</th>
              <th scope="col">Acción</th>
            </tr>
          </thead>
          <tbody>
            {visibleRequests.map((request) => <RequestRow key={request.id} request={request} onReview={onReview} />)}
            {visibleRequests.length === 0 && (
              <tr><td className="requests-empty" colSpan={7}>
                <div>
                  <strong>{data ? 'No hay solicitudes por mostrar' : 'Solicitudes no disponibles'}</strong>
                  <span>{data ? emptyHint : 'Aquí aparecerán las solicitudes pendientes de la asociación.'}</span>
                </div>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      <footer className="requests-footer">
        <p aria-live="polite">{data && `Mostrando ${numberFormat.format(visibleRequests.length)} de ${numberFormat.format(filtered.length)} ${filtered.length === 1 ? 'solicitud' : 'solicitudes'}`}</p>
        <div className="pagination" role="group" aria-label="Paginación de solicitudes">
          <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Anterior</button>
          <span aria-live="polite">{filtered.length > 0 ? `${numberFormat.format(currentPage)} de ${numberFormat.format(totalPages)}` : '—'}</span>
          <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>Siguiente</button>
        </div>
      </footer>
    </section>
  )
}
