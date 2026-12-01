import { useEffect, useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { RanchData } from '../../api/types'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { ReviewEvidenceLink } from '../Connected/ReviewEvidenceLink'
import { ReviewNavigation } from '../Connected/ReviewNavigation'
import { ReviewResolutionForm } from '../Connected/ReviewResolutionForm'
import detailStyles from '../RequestDetail/RequestDetail.module.css'
import { requestDate, statuses } from './affiliationRequests'
import type { RequestStatus } from './affiliationRequests'
import { belongsToCorrectionInbox, correctionKinds, correctionListPath, correctionResolution, reloadCorrection } from './correctionRequests'
import type { CorrectionQuery, CorrectionRequest } from './correctionRequests'
import styles from './RequestsPage.module.css'

function statusLabel(status: RequestStatus) {
  return statuses.find(({ value }) => value === status)?.singular ?? status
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
        <div><h1>Solicitudes de corrección</h1><p>Correcciones de nacimiento y consolidaciones de identidad animal.</p></div>
      </header>
      <ReviewNavigation current="corrections" />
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
  const [revision, setRevision] = useState(0)
  const ranches = useResource<RanchData[]>(canReadRanches
    ? `/associations/${encodeURIComponent(associationId)}/ranches/?page_size=100` : undefined)
  const resource = useResource<CorrectionRequest[]>(selected ? undefined : correctionListPath(associationId, query), revision)
  const ranchName = (id: string) => ranches.result?.data.find((ranch) =>
    ranch.id === id && ranch.affiliation?.association_id === associationId)?.nombre ?? id

  if (selected) return <CorrectionDetail key={selected.id} initial={selected} associationId={associationId}
    userId={userId} ranchName={ranchName(selected.ranch_id)} back={() => setSelected(undefined)}
    onResolved={() => {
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
      <ResourceState loading={resource.loading} error={resource.error} retry={() => {
        setQuery({ ...query, page: 1 })
        setRevision((value) => value + 1)
      }} />
      {resource.result && <>
        <RanchTable label="Solicitudes de corrección" columns={['Solicitud', 'Rancho', 'Fecha', 'Estado', 'Acción']}
          rows={resource.result.data.filter((row) => belongsToCorrectionInbox(row, associationId)).map((row) => ({
            id: row.id,
            cells: [
              correctionKinds[row.kind], ranchName(row.ranch_id),
              <time key="date" dateTime={row.created_at}>{requestDate(row.created_at)}</time>, statusLabel(row.status),
              <button key="detail" type="button" className={ui.textAction}
                aria-label={`Ver ${correctionKinds[row.kind]} de ${ranchName(row.ranch_id)}`}
                onClick={() => setSelected(row)}>Ver detalle</button>,
            ],
          }))} />
        <Pager pagination={resource.result.meta.pagination} onPage={(page) => setQuery({ ...query, page })} />
      </>}
    </>
  )
}

function CorrectionDetail({ initial, associationId, userId, ranchName, back, onResolved }: {
  initial: CorrectionRequest; associationId: string; userId?: string; ranchName: string; back: () => void; onResolved: () => void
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
      {request ? <CorrectionRecord key={`${request.id}:${request.version}:${revision}`} request={request} userId={userId} associationId={associationId}
        refresh={refresh} onResolved={() => { onResolved(); refresh() }} /> : <>
        <ResourceState loading={!latest} error={latest?.error} retry={refresh} />
        {latest && !latest.error && <p role="status">La solicitud ya no está disponible en esta asociación.</p>}
      </>}
    </section>
  )
}

const changeLabels: Record<string, string> = {
  fecha_efectiva: 'Fecha del parto', hora_efectiva: 'Hora del parto', gestacion_id: 'Gestación vinculada',
  crias: 'Datos de las crías', anular_crias: 'Crías que se solicita anular', evidence_replace: 'Sustitución de evidencia',
  canonical_animal_id: 'Animal que conserva la identidad', duplicate_animal_id: 'Animal con identidad duplicada',
  canonical_version: 'Versión del animal que conserva la identidad', duplicate_version: 'Versión del animal duplicado',
  animal_id: 'Animal', base_version: 'Versión', padre: 'Padre', sexo: 'Sexo', raza_codigo: 'Raza', color_codigo: 'Color',
  peso_nacimiento_kg: 'Peso al nacimiento (kg)', condicion_nacimiento: 'Condición al nacimiento',
  old_file_id: 'Archivo anterior', new_file_id: 'Archivo nuevo',
}

function ChangeValue({ value }: { value: unknown }) {
  if (Array.isArray(value)) return <ul>{value.map((item, index) => <li key={index}><ChangeValue value={item} /></li>)}</ul>
  if (value && typeof value === 'object') return <dl>{Object.entries(value).map(([field, nested]) => (
    <div key={field}><dt>{changeLabels[field] ?? field}</dt><dd><ChangeValue value={nested} /></dd></div>
  ))}</dl>
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  return value == null ? 'Sin valor' : String(value)
}

function CorrectionRecord({ request, userId, associationId, refresh, onResolved }: {
  request: CorrectionRequest; userId?: string; associationId: string; refresh: () => void; onResolved: () => void
}) {
  const birth = request.kind === 'BIRTH_CORRECTION' ? request : undefined
  const consolidation = request.kind === 'ANIMAL_CONSOLIDATION' ? request : undefined
  const requesterId = birth?.requested_by?.id ?? consolidation?.requester_id
  const resolvedAt = birth?.resolved_at ?? consolidation?.resolution?.resolved_at
  const resolvedBy = birth?.resolved_by?.nombre || birth?.resolved_by?.id || consolidation?.resolution?.resolved_by
  const resolutionReason = birth?.resolution_reason ?? consolidation?.resolution?.motivo
  const resolution = correctionResolution(associationId, request)
  const changes = birth?.proposed_changes ?? Object.entries(consolidation?.proposed_changes ?? {}).map(([field, value]) => ({ field, value }))

  return (
    <>
      <dl className={detailStyles.requestOverview}>
        <div><dt>Solicitante</dt><dd>{birth?.requested_by?.nombre || requesterId || '—'}</dd></div>
        <div><dt>Fecha de solicitud</dt><dd><time dateTime={request.created_at}>{requestDate(request.created_at)}</time></dd></div>
        <div><dt>{birth ? 'Referencia del parto' : 'Referencia del animal'}</dt><dd>{request.resource_id}</dd></div>
        <div><dt>Versión revisada</dt><dd>{request.resource_version}</dd></div>
        {birth && <div><dt>Versión vigente</dt><dd>{birth.current_resource_version}</dd></div>}
        {birth && request.status === 'PENDING' && <div><dt>Atención prevista</dt>
          <dd><time dateTime={birth.attention_due_at}>{requestDate(birth.attention_due_at)}</time></dd></div>}
      </dl>
      <div className={detailStyles.requestDetailGrid}>
        <div className={detailStyles.requestDetailColumn}>
          <section className={`${ui.panel} ${detailStyles.requestCard}`}>
            <h2>Cambios propuestos</h2>
            <p>{request.motivo}</p>
            <dl className={detailStyles.requestContext}>{changes.map(({ field, value }) =>
              <div key={field}><dt>{changeLabels[field] ?? field}</dt><dd><ChangeValue value={value} /></dd></div>)}</dl>
            {birth?.previous_request_id && <p>Solicitud anterior {birth.previous_request_id}</p>}
          </section>
          <section className={`${ui.panel} ${detailStyles.requestCard}`}>
            <h2>Evidencia</h2>
            {request.evidence_ids.length > 0 && <ul>{request.evidence_ids.map((id, index) =>
              <li key={id}><ReviewEvidenceLink id={id} position={index + 1} /></li>)}</ul>}
            {request.sin_evidencia_motivo && <p>{request.sin_evidencia_motivo}</p>}
          </section>
          {request.status !== 'PENDING' && <section className={`${ui.panel} ${detailStyles.requestCard}`}>
            <h2>Resolución</h2>
            {resolvedAt && <p><time dateTime={resolvedAt}>{requestDate(resolvedAt)}</time></p>}
            {resolvedBy && <p>Registrada por {resolvedBy}.</p>}
            {resolutionReason && <p>{resolutionReason}</p>}
          </section>}
        </div>
        {request.status === 'PENDING' && <section className={`${ui.panel} ${detailStyles.requestCard}`}>
          <h2>Resolver solicitud</h2>
          {birth?.attention_overdue && <p>El plazo de primera atención venció.</p>}
          {birth?.escalation_due && <p>La solicitud requiere atención del administrador.</p>}
          {birth?.reminder_due && !birth.escalation_due && <p>La solicitud tiene un recordatorio de atención pendiente.</p>}
          {resolution.changed && <p>El parto cambió desde la solicitud. Para aprobar una corrección se requiere revisar una propuesta sobre la versión vigente.</p>}
          {userId === requesterId ? <p>La decisión corresponde a un revisor distinto del solicitante.</p> :
            <ReviewResolutionForm embedded path={resolution.path} version={request.version} resourceVersion={resolution.resourceVersion}
              decisions={resolution.decisions} refresh={refresh} onResolved={onResolved} />}
        </section>}
      </div>
    </>
  )
}
