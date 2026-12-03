import { useEffect, useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { RanchData } from '../../api/types'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { ReviewEvidenceNotice } from '../Connected/ReviewEvidenceNotice'
import { ReviewNavigation } from '../Connected/ReviewNavigation'
import { ReviewResolutionForm } from '../Connected/ReviewResolutionForm'
import detailStyles from '../RequestDetail/RequestDetail.module.css'
import { birthConditionLabel, sexLabel } from '../DuplicateReviews/duplicateData'
import { isInternalReference, ranchDate, requestDate, statuses } from './affiliationRequests'
import type { RequestStatus } from './affiliationRequests'
import { belongsToCorrectionInbox, birthTimeAuditPath, confirmsCorrection, correctionKinds, correctionListPath, correctionResolution, reloadCorrection, reviewedBirthTime } from './correctionRequests'
import type { BirthAuditEvent, CorrectionQuery, CorrectionRequest } from './correctionRequests'
import styles from './RequestsPage.module.css'

function statusLabel(status: RequestStatus) {
  return statuses.find(({ value }) => value === status)?.singular ?? '—'
}

export function ConnectedCorrections({ associationId }: { associationId?: string }) {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const membership = session.user?.memberships.find((item) =>
    item.scope_type === 'ASSOCIATION' && item.scope_id === associationId &&
    (item.profile === 'ASSOCIATION_ADMIN' || item.profile === 'EVALUATOR_TECH') &&
    Array.isArray(item.permissions) && item.permissions.every((permission) => typeof permission === 'string') &&
    item.permissions.includes('correction.resolve'))

  return (
    <main className={ui.page} id="solicitudes-correcciones" tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div><h1>Solicitudes de corrección</h1><p>Consulta las propuestas de corrección de registros de la asociación.</p></div>
      </header>
      <ReviewNavigation current="corrections" associationId={associationId} />
      {associationId && membership ? (
        <CorrectionInbox key={`${session.user?.id}:${session.generation}:${associationId}`} associationId={associationId}
          canReadRanches={membership.permissions.includes('affiliation.read_shared')} userId={session.user?.id} />
      ) : <p>{associationId ? 'Tu perfil no tiene permiso para revisar las correcciones de esta asociación.' :
        'Selecciona una asociación para consultar sus solicitudes de corrección.'}</p>}
    </main>
  )
}

function CorrectionInbox({ associationId, canReadRanches, userId }: {
  associationId: string; canReadRanches: boolean; userId?: string
}) {
  const [query, setQuery] = useState<CorrectionQuery>({ page: 1, status: 'PENDING' })
  const [selected, setSelected] = useState<CorrectionRequest>()
  const [selectedRanchName, setSelectedRanchName] = useState<string>()
  const [revision, setRevision] = useState(0)
  const [saved, setSaved] = useState(false)
  const resource = useResource<CorrectionRequest[]>(selected ? undefined : correctionListPath(associationId, query), revision)
  const ranchName = (row: CorrectionRequest) => row.ranch_name || 'Nombre no disponible'

  if (selected) return <CorrectionDetail key={selected.id} initial={selected} associationId={associationId} saved={saved}
    userId={userId} ranchName={ranchName(selected)} back={() => setSelected(undefined)}
    onResolved={() => {
      setSaved(true)
      setQuery((current) => ({ ...current, page: 1 }))
      setRevision((value) => value + 1)
    }} />

  return (
    <>
      <div className={`${ui.tabs} ${styles.statusFilters}`} role="group" aria-label="Estado de la corrección">
        {statuses.map(({ value, label }) => <button type="button" key={value} aria-pressed={query.status === value}
          onClick={() => setQuery({ ...query, status: value, page: 1 })}>{label}</button>)}
      </div>
      <div className={styles.pageControls}>
        <label>Tipo de corrección
          <select value={query.kind ?? ''} onChange={(event) => {
            const kind = event.target.value as CorrectionQuery['kind'] | ''
            setQuery({ ...query, kind: kind || undefined, page: 1 })
          }}>
            <option value="">Todos los tipos</option>
            {Object.entries(correctionKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      {canReadRanches && <CorrectionRanchFilter associationId={associationId} value={query.ranchId} selectedName={selectedRanchName}
        onChange={(ranch) => {
          setSelectedRanchName(ranch?.nombre)
          setQuery((current) => ({ ...current, ranchId: ranch?.id, page: 1 }))
        }} />}
      <ResourceState loading={resource.loading} error={resource.error} retry={() => {
        setQuery({ ...query, page: 1 })
        setRevision((value) => value + 1)
      }} />
      {resource.result && <>
        <RanchTable label="Solicitudes de corrección" columns={['Solicitud', 'Rancho', 'Animal', 'Fecha', 'Estado', 'Acción']}
          rows={resource.result.data.filter((row) => belongsToCorrectionInbox(row, associationId)).map((row) => ({
            id: row.id,
            cells: [
              correctionKinds[row.kind], ranchName(row),
              (row.kind === 'BIRTH_CORRECTION' ? row.madre_folio : row.kind === 'ANIMAL_CONSOLIDATION' ? row.canonical_folio : null) || 'Folio no disponible',
              <time key="date" dateTime={row.created_at}>{requestDate(row.created_at)}</time>, statusLabel(row.status),
              <button key="detail" type="button" className={ui.textAction}
                aria-label={`Ver ${correctionKinds[row.kind]} de ${ranchName(row)}`}
                onClick={() => { setSaved(false); setSelected(row) }}>Ver detalle</button>,
            ],
          }))} />
        <Pager pagination={resource.result.meta.pagination} onPage={(page) => setQuery({ ...query, page })} />
      </>}
    </>
  )
}

function CorrectionRanchFilter({ associationId, value, selectedName, onChange }: {
  associationId: string; value?: string; selectedName?: string; onChange: (ranch?: RanchData) => void
}) {
  const [open, setOpen] = useState(Boolean(value))
  const [input, setInput] = useState('')
  const [criteria, setCriteria] = useState({ name: '', page: 1 })
  const [revision, setRevision] = useState(0)
  const params = new URLSearchParams({ page: String(criteria.page), page_size: '25' })
  if (criteria.name) params.set('nombre', criteria.name)
  const names = useResource<RanchData[]>(open
    ? `/associations/${encodeURIComponent(associationId)}/ranches/?${params}` : undefined, revision)
  const options = names.result?.data.filter((ranch) => ranch.affiliation?.association_id === associationId)
  const nameLength = [...input.trim()].length

  return <details className={`${ui.panel} ${styles.ranchFilterPanel}`} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{selectedName ? `Rancho: ${selectedName}` : 'Filtrar por rancho'}</summary>
    <form className={styles.ranchFilter} aria-label="Buscar rancho para filtrar correcciones" onSubmit={(event) => {
      event.preventDefault()
      if (nameLength === 1 || nameLength > 120) return
      setCriteria({ name: input.trim(), page: 1 })
    }}>
      <label>Buscar por nombre de rancho
        <input type="search" value={input} maxLength={120} onChange={(event) => setInput(event.target.value)} />
      </label>
      <button type="submit" disabled={nameLength === 1 || nameLength > 120}>Buscar rancho</button>
    </form>
    <ResourceState {...names} retry={() => setRevision((current) => current + 1)} />
    <label className={styles.ranchFilter}>Rancho
      <select value={value ?? ''} onChange={(event) => onChange(options?.find((ranch) => ranch.id === event.target.value))}>
        <option value="">Todos los ranchos autorizados</option>
        {value && !options?.some((item) => item.id === value) &&
          <option value={value}>{selectedName || 'Rancho seleccionado'}</option>}
        {options?.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
      </select>
    </label>
    {options?.length === 0 && <p>No hay ranchos en esta búsqueda.</p>}
    <Pager pagination={names.result?.meta.pagination} onPage={(page) => setCriteria((current) => ({ ...current, page }))}
      showResultCount={false} />
  </details>
}

function CorrectionDetail({ initial, associationId, userId, ranchName, saved, back, onResolved }: {
  initial: CorrectionRequest; associationId: string; userId?: string; ranchName: string; saved: boolean; back: () => void; onResolved: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [revision, setRevision] = useState(0)
  const [reloaded, setReloaded] = useState<{ revision: number; request?: CorrectionRequest; error?: string }>()
  const latest = reloaded?.revision === revision ? reloaded : undefined
  const request = revision ? latest?.request : initial
  const refresh = () => setRevision((value) => value + 1)

  useEffect(() => { heading.current?.focus() }, [])
  useEffect(() => {
    if (!revision) return
    const controller = new AbortController()
    const { signal } = controller
    void reloadCorrection(associationId, initial, (path) => apiSession.request<CorrectionRequest[]>(path, { signal }), signal).then(
      (request) => { if (!signal.aborted) setReloaded({ revision, request }) },
      (error: unknown) => {
        if (!signal.aborted) setReloaded({ revision, error: error instanceof Error ? error.message : 'No se pudo actualizar la solicitud.' })
      },
    )
    return () => controller.abort()
  }, [associationId, initial, revision])

  return (
    <section aria-labelledby="correction-detail-title">
      <button type="button" className={ui.textAction} onClick={back}>Volver a Correcciones</button>
      <div className={detailStyles.requestPageHeading}>
        <div><h2 id="correction-detail-title" ref={heading} tabIndex={-1}>{correctionKinds[initial.kind]}</h2><p>{ranchName}</p></div>
        {request && <span className={detailStyles.requestStatus} data-status={statusLabel(request.status)}>{statusLabel(request.status)}</span>}
      </div>
      {saved && <p role="status">Se registró la resolución de la solicitud.</p>}
      {request ? <CorrectionRecord key={`${request.id}:${request.version}:${revision}`} request={request} userId={userId} associationId={associationId} ranchName={ranchName}
        refresh={refresh} onResolved={() => { onResolved(); refresh() }} /> : <>
        <ResourceState loading={!latest} error={latest?.error} retry={refresh} />
        {latest && !latest.error && <p role="status">La solicitud ya no está disponible en esta asociación.</p>}
      </>}
    </section>
  )
}

const changeLabels: Record<string, string> = {
  fecha_efectiva: 'Fecha efectiva', hora_efectiva: 'Hora efectiva', causa: 'Causa de muerte', gestacion_id: 'Gestación vinculada',
  crias: 'Datos de las crías', anular_crias: 'Crías que se solicita anular', evidence_replace: 'Sustitución de evidencia',
  animal_id: 'Folio', padre: 'Padre', sexo: 'Sexo', raza_codigo: 'Raza', color_codigo: 'Color',
  peso_nacimiento_kg: 'Peso al nacimiento (kg)', condicion_nacimiento: 'Condición al nacimiento',
  tipo: 'Tipo', certeza: 'Certeza', motivo: 'Motivo', referencia_externa_id: 'Registro externo',
}

const parentLabels: Readonly<Record<string, string>> = {
  INTERNAL: 'Animal registrado', EXTERNAL: 'Animal externo', PRESUMED: 'Presunto', UNKNOWN: 'Desconocido',
  DECLARED: 'Declarada', DOCUMENTED: 'Documentada', GENETICALLY_VERIFIED: 'Verificada por genética',
}

function ChangeValue({ value, field, childFolios }: { value: unknown; field: string; childFolios?: Record<string, string> }) {
  if (field === 'evidence_replace' && value && typeof value === 'object') {
    const previous = 'old_file_id' in value && typeof value.old_file_id === 'string' ? value.old_file_id : undefined
    const proposed = 'new_file_id' in value && typeof value.new_file_id === 'string' ? value.new_file_id : undefined
    return <div>
      {previous && <ReviewEvidenceNotice position={1} label="Archivo actual" />}
      {proposed && <ReviewEvidenceNotice position={2} label="Archivo propuesto" />}
    </div>
  }
  if (field === 'gestacion_id') return value ? 'Cambiar la gestación asociada al parto' : 'Quitar la gestación asociada al parto'
  if (Array.isArray(value)) return <ul>{value.map((item, index) => <li key={index}><ChangeValue value={item} field={field} childFolios={childFolios} /></li>)}</ul>
  if (value && typeof value === 'object') return <dl>{Object.entries(value)
    .filter(([key]) => key !== 'base_version' && key !== 'evidence_ids').map(([key, nested]) => (
      <div key={key}><dt>{changeLabels[key] ?? key.replaceAll('_', ' ')}</dt><dd><ChangeValue value={nested} field={key} childFolios={childFolios} /></dd></div>
    ))}</dl>
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (typeof value !== 'string') return typeof value === 'number' ? value : 'Sin dato'
  if (field === 'fecha_efectiva') return ranchDate(value)
  if (field === 'sexo') return sexLabel[value] ?? '—'
  if (field === 'condicion_nacimiento') return birthConditionLabel[value] ?? '—'
  if (field === 'tipo' || field === 'certeza') return parentLabels[value] ?? '—'
  if (isInternalReference(value)) return (field === 'animal_id' && childFolios?.[value]) || 'Folio no disponible'
  return value
}

function CorrectionRecord({ request, userId, associationId, ranchName, refresh, onResolved }: {
  request: CorrectionRequest; userId?: string; associationId: string; ranchName: string; refresh: () => void; onResolved: () => void
}) {
  const birth = request.kind === 'BIRTH_CORRECTION' ? request : undefined
  const consolidation = request.kind === 'ANIMAL_CONSOLIDATION' ? request : undefined
  const institutional = request.kind !== 'ANIMAL_CONSOLIDATION' ? request : undefined
  const death = request.kind === 'DEATH_CORRECTION' || request.kind === 'DEATH_ANNULMENT' ? request : undefined
  const requesterId = institutional?.requested_by?.id ?? consolidation?.requester_id
  const resolvedAt = institutional?.resolved_at ?? consolidation?.resolution?.resolved_at
  const resolvedBy = institutional?.resolved_by?.nombre || consolidation?.resolved_by_name
  const resolutionReason = institutional?.resolution_reason ?? consolidation?.resolution?.motivo
  const resolution = correctionResolution(associationId, request)
  const changes = birth?.proposed_changes ?? Object.entries(death?.proposed_changes ?? {}).map(([field, value]) => ({ field, value }))
  const compareBirthTime = birth && request.status === 'PENDING' && request.evidence_ids.length === 0 &&
    changes.some(({ field }) => field === 'hora_efectiva')
  const [auditRevision, setAuditRevision] = useState(0)
  const audit = useResource<BirthAuditEvent[]>(compareBirthTime ? birthTimeAuditPath(birth) : undefined, auditRevision)
  const originalTime = birth && audit.result ? reviewedBirthTime(audit.result.data, birth) : undefined
  const originalDate = birth && ranchDate(birth.birth_date) !== '—' ? ranchDate(birth.birth_date) : undefined
  const originalValues = new Map([['fecha_efectiva', originalDate], ['hora_efectiva', originalTime]])
  const hasComparableOriginal = changes.length > 0 && changes.every(({ field }) => originalValues.get(field) !== undefined)
  const canCompare = hasComparableOriginal && request.evidence_ids.length === 0

  return (
    <>
      <dl className={detailStyles.requestOverview}>
        <div><dt>Solicitante</dt><dd>{institutional?.requested_by?.nombre || consolidation?.requested_by_name || 'Nombre no disponible'}</dd></div>
        <div><dt>Fecha de solicitud</dt><dd><time dateTime={request.created_at}>{requestDate(request.created_at)}</time></dd></div>
        <div><dt>Rancho</dt><dd>{ranchName}</dd></div>
        {institutional && request.status === 'PENDING' && <div><dt>Atención prevista</dt>
          <dd><time dateTime={institutional.attention_due_at}>{requestDate(institutional.attention_due_at)}</time></dd></div>}
      </dl>
      <div className={detailStyles.requestDetailGrid}>
        <div className={detailStyles.requestDetailColumn}>
          <section className={`${ui.panel} ${detailStyles.requestCard}`}>
            <h2>Cambio solicitado</h2>
            {consolidation ? <dl className={detailStyles.requestContext}>
              <dt>Folio que se conserva</dt><dd>{consolidation.canonical_folio || 'Folio no disponible'}</dd>
              <dt>Folio del registro duplicado</dt><dd>{consolidation.duplicate_folio || 'Folio no disponible'}</dd>
            </dl> : changes.length > 0 ? (
              <div className={detailStyles.requestComparisonScroll} role="region" aria-label="Comparación del cambio solicitado" tabIndex={0}>
                <table className={detailStyles.requestDiff}>
                  <thead><tr><th scope="col">Campo</th><th scope="col">Registro original</th><th scope="col">Propuesta</th></tr></thead>
                  <tbody>{changes.map(({ field, value }) => (
                    <tr key={field}>
                      <th scope="row">{changeLabels[field] ?? field.replaceAll('_', ' ')}</th>
                      <td>{originalValues.get(field) ? <span>{originalValues.get(field)}</span> : 'No disponible'}</td>
                      <td><div className={detailStyles.requestProposedValue}>
                        <ChangeValue value={value} field={field} childFolios={birth?.child_folios} />
                      </div></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p>{request.kind === 'DEATH_ANNULMENT' ? 'Anular el registro de muerte.' : 'Esta solicitud no incluye cambios por campo.'}</p>}
            {birth?.previous_request_id && <p>Esta propuesta actualiza una solicitud anterior.</p>}
          </section>
          {request.motivo && <section className={`${ui.panel} ${detailStyles.requestCard}`}>
            <h2>Motivo de la corrección</h2>
            <p>{request.motivo}</p>
          </section>}
          <section className={`${ui.panel} ${detailStyles.requestCard}`}>
            <h2>Evidencia adjunta</h2>
            {request.evidence_ids.length > 0 && <ul>{request.evidence_ids.map((id, index) =>
              <li key={id}><ReviewEvidenceNotice position={index + 1} /></li>)}</ul>}
            {request.sin_evidencia_motivo && <p>{request.sin_evidencia_motivo}</p>}
            {!request.evidence_ids.length && !request.sin_evidencia_motivo && <p>Esta solicitud no tiene archivos adjuntos.</p>}
          </section>
        </div>
        <div className={detailStyles.requestDetailColumn}>
          <section className={`${ui.panel} ${detailStyles.requestCard}`}>
            <h2>Contexto del registro</h2>
            <dl className={detailStyles.requestContext}>
              <dt>Rancho</dt><dd>{ranchName}</dd>
              {birth && <><dt>Folio de la madre</dt><dd>{birth.madre_folio || 'Folio no disponible'}</dd>
                <dt>Fecha del parto</dt><dd>{ranchDate(birth.birth_date)}</dd></>}
              <dt>Versión del registro</dt><dd>{request.resource_version}</dd>
            </dl>
          </section>
          <section className={`${ui.panel} ${detailStyles.requestCard}`}>
            <h2>Historial de la solicitud</h2>
            <ol className={detailStyles.requestTimeline}>
              <li><time dateTime={request.created_at}>{requestDate(request.created_at)}</time><p>Solicitud recibida.</p></li>
              {request.status !== 'PENDING' && <li>
                {resolvedAt && <time dateTime={resolvedAt}>{requestDate(resolvedAt)}</time>}
                <p>{statusLabel(request.status)}{resolvedBy ? ` por ${resolvedBy}` : ''}.</p>
                {resolutionReason && <p className={detailStyles.requestMuted}>{resolutionReason}</p>}
              </li>}
              {request.status === 'PENDING' && institutional?.attention_overdue &&
                <li className={detailStyles.requestTimelineOverdue}>El plazo de primera atención venció.</li>}
            </ol>
          </section>
        </div>
      </div>
      {request.status === 'PENDING' && <section className={`${ui.panel} ${detailStyles.requestCard} ${detailStyles.connectedResolution}`}>
        <h2>Resolver solicitud</h2>
        {birth?.escalation_due && <p>La solicitud requiere atención del administrador.</p>}
        {institutional?.reminder_due && !birth?.escalation_due && <p>La solicitud tiene un recordatorio de atención pendiente.</p>}
        {resolution.changed && <p>El registro cambió desde la solicitud. Para aprobar se requiere revisar una propuesta sobre la versión vigente.</p>}
        <ResourceState {...audit} retry={() => setAuditRevision((value) => value + 1)} />
        {!canCompare && !audit.loading && <p>La solicitud permanece pendiente hasta que se pueda comparar el registro y consultar la evidencia disponible en el ámbito institucional.</p>}
        {userId === requesterId ? <p>La decisión corresponde a un revisor distinto del solicitante.</p> :
          canCompare && <ReviewResolutionForm embedded path={resolution.path} version={request.version} resourceVersion={resolution.resourceVersion}
            decisions={resolution.decisions} confirms={(result, operationId, decision) => confirmsCorrection(result, request, operationId, decision)}
            refresh={refresh} onResolved={onResolved} />}
      </section>}
    </>
  )
}
