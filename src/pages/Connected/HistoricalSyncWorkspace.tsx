import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { Membership } from '../../api/types'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { ReviewNavigation } from './ReviewNavigation'
import { Pager, ResourceState } from './ResourceState'
import styles from './Connected.module.css'
import formStyles from './ReviewResolutionForm.module.css'

type HistoricalReview = {
  review_id: string; operation_id: string; version: number; kind: string; author_id: string;
  received_at: string; fecha_efectiva: string; resource_id: string | null; payload: Record<string, unknown>;
  capture_context: { declared_at?: string | null; server_reference_at?: string | null; time_confidence?: string | null } | null;
}

type SyncConflict = {
  conflict_id: string; operation_id: string; ranch_id: string; resource_id: string | null; version: number; kind: string; received_at: string;
  conflict: { current_version?: number | null; base_version?: number | null; reason?: string;
    current_values?: Record<string, unknown>; proposed_values?: Record<string, unknown>; conflicting_fields?: string[] } | null;
}

type DecisionOption = { value: string; label: string }
type DecisionFields = { value: string; evidence: string; reason: string }
type WritePayload = { operation_id: string; base_version: number; reason: string; decision?: string; action?: string;
  verified_capture_at?: string; resource_version?: number; fields?: { corral_id: string | null } }

const dateFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
const withTimezone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i
const validUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const historyDecisions = [{ value: 'ADMIT', label: 'Admitir captura' }, { value: 'REJECT', label: 'Rechazar captura' }]
const keepCurrent = { value: 'KEEP_CURRENT', label: 'Conservar el registro vigente' }
const conflictDecisions = [keepCurrent, { value: 'ACCEPT_PROPOSED', label: 'Aplicar el corral propuesto' },
  { value: 'MERGE_FIELDS', label: 'Indicar el corral revisado' }]
const labels: Record<string, string> = {
  DEATH_CREATE: 'Muerte', ISOLATION_CREATE: 'Aislamiento', MISSING_REPORT_CREATE: 'Animal extraviado',
  ANIMAL_CREATE: 'Alta de animal', REINTEGRATION_CREATE: 'Reintegración',
  ANIMAL_DEATH: 'Muerte', ANIMAL_ISOLATION: 'Aislamiento', ANIMAL_MISSING: 'Animal extraviado', ANIMAL_PURCHASE: 'Alta de animal',
  ANIMAL_REINTEGRATION: 'Reintegración', BIRTH_CREATE: 'Parto', BIRTH_REVIEW: 'Parto en revisión', CORRAL_ASSIGNMENT: 'Asignación de corral',
  FINANCIAL_ENTRY_CREATE: 'Asiento financiero', TREATMENT_CREATE: 'Tratamiento', TREATMENT_BATCH_CREATE: 'Tratamiento por lote',
  WEANING_CREATE: 'Destete', WEIGHT_CREATE: 'Peso',
}
const statuses: Record<string, string> = {
  CONFIRMED: 'Confirmada', EVIDENCE_PENDING: 'Pendiente de evidencia', UNDER_REVIEW: 'En revisión de dominio', REJECTED: 'Rechazada',
}

function canReview(membership: Membership) {
  return membership.scope_type === 'RANCH' && membership.profile === 'OWNER' && Array.isArray(membership.permissions) &&
    (membership.permissions.includes('animal.edit_direct') || membership.permissions.includes('finance.authorize'))
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? dateFormat.format(date) : value
}

export function HistoricalSyncWorkspace() {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const ranches = [...new Map((session.user?.memberships ?? []).filter(canReview).map((item) => [item.scope_id, item])).values()]
  return <main id="revision-sincronizacion" className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Capturas sincronizadas</h1>
      <p>Revisa capturas históricas y conflictos de los ranchos donde eres propietario autorizado.</p></div></header>
    <ReviewNavigation current="sync" />
    {ranches.length ? <RanchSelection key={`${session.user?.id}:${session.generation}`} ranches={ranches} /> :
      <p>Tu cuenta no tiene un vínculo directo de propietario con permiso para revisar capturas.</p>}
  </main>
}

function RanchSelection({ ranches }: { ranches: Membership[] }) {
  const [ranchId, setRanchId] = useState('')
  const [view, setView] = useState<'history' | 'conflicts'>('history')
  const ranch = ranches.find(({ scope_id }) => scope_id === ranchId)
  return <>
    <div className={styles.fields}><label>Rancho<select value={ranch?.scope_id ?? ''} onChange={(event) => setRanchId(event.target.value)}>
      <option value="">Selecciona un rancho propio</option>
      {ranches.map((item) => <option key={item.scope_id} value={item.scope_id}>{item.scope_name}</option>)}
    </select></label></div>
    {ranch && <>
      <div role="group" aria-label="Tipo de revisión" className={ui.tabs}>
        <button type="button" aria-pressed={view === 'history'} onClick={() => setView('history')}>Capturas históricas</button>
        <button type="button" aria-pressed={view === 'conflicts'} onClick={() => setView('conflicts')}>Conflictos</button>
      </div>
      {view === 'history' ? <HistoryQueue key={ranch.scope_id} ranchId={ranch.scope_id} /> : <ConflictQueue key={ranch.scope_id} ranch={ranch} />}
    </>}
  </>
}

function HistoryQueue({ ranchId }: { ranchId: string }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [selectedId, setSelectedId] = useState('')
  const [notice, setNotice] = useState('')
  const resource = useResource<HistoricalReview[]>(`/sync/reviews/?ranch_id=${encodeURIComponent(ranchId)}&page=${page}&page_size=25`, revision)
  const selected = resource.result?.data.find(({ review_id }) => review_id === selectedId)
  const refresh = () => { setSelectedId(''); setPage(1); setRevision((value) => value + 1) }
  return <>
    {notice && <p role="status">{notice}</p>}
    <ResourceState {...resource} retry={refresh} />
    {resource.result && <>
      <RanchTable label="Capturas históricas pendientes" columns={['Tipo', 'Fecha efectiva', 'Recibida', 'Referencia', 'Acción']}
        rows={resource.result.data.map((row) => ({ id: row.review_id, cells: [labels[row.kind] ?? row.kind, row.fecha_efectiva,
          formatDate(row.received_at), row.operation_id,
          <button key="review" className={ui.textAction} type="button" aria-expanded={row.review_id === selectedId} onClick={() => {
            setSelectedId(row.review_id); setNotice('')
          }}>Revisar captura</button>] }))} />
      <Pager pagination={resource.result.meta.pagination} onPage={(next) => { setSelectedId(''); setPage(next) }} />
    </>}
    {selected && <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="historical-sync-detail">
      <h2 id="historical-sync-detail">{labels[selected.kind] ?? selected.kind}</h2>
      <dl className={styles.facts}>
        <div><dt>Autor de la captura</dt><dd>{selected.author_id}</dd></div>
        <div><dt>Operación</dt><dd>{selected.operation_id}</dd></div>
        <div><dt>Versión</dt><dd>{selected.version}</dd></div>
        {selected.resource_id && <div><dt>Recurso</dt><dd>{selected.resource_id}</dd></div>}
        <div><dt>Instante declarado</dt><dd>{selected.capture_context?.declared_at ?? '—'}</dd></div>
        <div><dt>Referencia del servidor</dt><dd>{selected.capture_context?.server_reference_at ?? '—'}</dd></div>
        {selected.capture_context?.time_confidence && <div><dt>Comprobación del tiempo</dt>
          <dd>{selected.capture_context.time_confidence === 'CONTRASTABLE' ? 'Contrastable' : 'Incierta'}</dd></div>}
      </dl>
      <RecordFields title="Datos de la captura" fields={selected.payload} />
      <SyncDecision key={`${selected.review_id}:${selected.version}`} path={`/sync/reviews/${encodeURIComponent(selected.review_id)}/resolve/`}
        version={selected.version} options={historyDecisions} kind="history" identify={(data) => data.review_id === selected.review_id}
        refresh={refresh} onResolved={(status) => { setNotice(`Resultado de la captura · ${statuses[status] ?? status}`); refresh() }} />
      <button type="button" className={ui.textAction} onClick={() => setSelectedId('')}>Cerrar captura</button>
    </section>}
  </>
}

function ConflictQueue({ ranch }: { ranch: Membership }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [selectedId, setSelectedId] = useState('')
  const [notice, setNotice] = useState('')
  const resource = useResource<SyncConflict[]>(`/sync/conflicts/?ranch_id=${encodeURIComponent(ranch.scope_id)}&page=${page}&page_size=25`, revision)
  const inRanch = resource.result?.data.filter((row) => row.ranch_id === ranch.scope_id)
  const selected = inRanch?.find(({ conflict_id }) => conflict_id === selectedId)
  const details = selected?.conflict
  const resourceVersion = details?.current_version ?? undefined
  const corral = selected?.kind === 'CORRAL_ASSIGNMENT' && ranch.permissions.includes('animal.edit_direct')
  const finance = selected?.kind === 'FINANCIAL_ENTRY_CREATE' && ranch.permissions.includes('finance.authorize')
  const canApplyCorral = corral && resourceVersion && ranch.permissions.includes('animal.capture')
  const options = canApplyCorral ? conflictDecisions : corral || finance ? [keepCurrent] : []
  const refresh = () => { setSelectedId(''); setPage(1); setRevision((value) => value + 1) }
  return <>
    {notice && <p role="status">{notice}</p>}
    <ResourceState {...resource} retry={refresh} />
    {inRanch && <>
      <RanchTable label="Conflictos pendientes del rancho" columns={['Tipo', 'Recibido', 'Referencia', 'Acción']}
        rows={inRanch.map((row) => ({ id: row.conflict_id, cells: [labels[row.kind] ?? row.kind, formatDate(row.received_at), row.operation_id,
          <button type="button" key="detail" className={ui.textAction} aria-expanded={row.conflict_id === selectedId} onClick={() => {
            setSelectedId(row.conflict_id); setNotice('')
          }}>Ver conflicto</button>] }))} />
      <Pager pagination={resource.result?.meta.pagination} onPage={(next) => { setSelectedId(''); setPage(next) }} />
    </>}
    {selected && <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="sync-conflict-detail">
      <h2 id="sync-conflict-detail">{labels[selected.kind] ?? selected.kind}</h2>
      <dl className={styles.facts}>
        <div><dt>Operación</dt><dd>{selected.operation_id}</dd></div>
        <div><dt>Recurso</dt><dd>{selected.resource_id ?? '—'}</dd></div>
        <div><dt>Versión base</dt><dd>{details?.base_version ?? '—'}</dd></div>
        <div><dt>Versión vigente</dt><dd>{resourceVersion ?? '—'}</dd></div>
        <div><dt>Motivo del conflicto</dt><dd>{details?.reason ?? '—'}</dd></div>
      </dl>
      <RecordFields title="Registro vigente" fields={details?.current_values} />
      <RecordFields title="Propuesta recibida" fields={details?.proposed_values} />
      {options.length ? <SyncDecision key={`${selected.conflict_id}:${selected.version}:${resourceVersion}`} kind="conflict"
        path={`/sync/conflicts/${encodeURIComponent(selected.conflict_id)}/resolve/`} version={selected.version} resourceVersion={resourceVersion}
        options={options} identify={(data) => data.operation_id === selected.operation_id} refresh={refresh}
        onResolved={(status) => { setNotice(`Resultado del conflicto · ${statuses[status] ?? status}`); refresh() }} /> :
        <p>Este tipo de conflicto requiere su trámite de dominio.</p>}
      <button type="button" className={ui.textAction} onClick={() => setSelectedId('')}>Cerrar conflicto</button>
    </section>}
  </>
}

function RecordFields({ title, fields }: { title: string; fields?: Record<string, unknown> }) {
  if (!fields || !Object.keys(fields).length) return null
  return <details><summary>{title}</summary><dl className={styles.facts}>
    {Object.entries(fields).map(([key, value]) => <div key={key}><dt>{key.replaceAll('_', ' ')}</dt>
      <dd>{value == null ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value)}</dd></div>)}
  </dl></details>
}

function buildBody(fields: DecisionFields, version: number, kind: 'history' | 'conflict', resourceVersion?: number): WritePayload {
  const common = { operation_id: crypto.randomUUID(), base_version: version, reason: fields.reason.trim() }
  if (kind === 'history') return { ...common, decision: fields.value,
    ...(fields.value === 'ADMIT' && fields.evidence.trim() ? { verified_capture_at: fields.evidence.trim() } : {}) }
  return { ...common, action: fields.value,
    ...(fields.value !== 'KEEP_CURRENT' ? { resource_version: resourceVersion } : {}),
    ...(fields.value === 'MERGE_FIELDS' ? { fields: { corral_id: fields.evidence.trim().toLowerCase() || null } } : {}) }
}

function SyncDecision({ path, version, kind, resourceVersion, options, identify, onResolved, refresh }: {
  path: string; version: number; kind: 'history' | 'conflict'; resourceVersion?: number; options: DecisionOption[];
  identify: (data: { review_id?: string; operation_id?: string }) => boolean; onResolved: (status: string) => void; refresh: () => void;
}) {
  const [fields, setFields] = useState({ value: '', evidence: '', reason: '' })
  const [phase, setPhase] = useState<'ready' | 'saving' | 'retry' | 'refresh'>('ready')
  const [error, setError] = useState('')
  const pending = useRef<AbortController>(undefined)
  const attempt = useRef<WritePayload>(undefined)
  useEffect(() => () => pending.current?.abort(), [])

  const evidence = fields.evidence.trim()
  const invalidTime = fields.value === 'ADMIT' && Boolean(evidence) && (!withTimezone.test(evidence) || !Number.isFinite(Date.parse(evidence)))
  const invalidCorral = fields.value === 'MERGE_FIELDS' && Boolean(evidence) && !validUuid.test(evidence)
  const reasonSize = [...fields.reason.trim()].length
  const ready = options.some(({ value }) => value === fields.value) && !invalidTime && !invalidCorral && reasonSize >= 10 && reasonSize <= 1000

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || pending.current || phase === 'refresh') return
    const controller = new AbortController()
    pending.current = controller
    setPhase('saving'); setError('')
    try {
      const body = attempt.current ??= buildBody(fields, version, kind, resourceVersion)
      const { data } = await apiSession.request<{ review_id?: string; operation_id?: string; status: string }>(path,
        { method: 'POST', body, signal: controller.signal })
      if (controller.signal.aborted) return
      if (!data?.status || !identify(data)) throw new ApiError(502, 'No se pudo comprobar el resultado. Reintenta la misma resolución.')
      onResolved(data.status)
    } catch (cause) {
      if (controller.signal.aborted) return
      const uncertain = cause instanceof ApiError && (cause.status === 0 || cause.status >= 500)
      if (!uncertain) attempt.current = undefined
      setPhase(uncertain ? 'retry' : cause instanceof ApiError && [403, 404, 409].includes(cause.status) ? 'refresh' : 'ready')
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar la resolución.')
    } finally {
      pending.current = undefined
    }
  }

  return <form className={formStyles.form} onSubmit={submit}>
    <fieldset disabled={phase !== 'ready'}>
      <label>Decisión<select required value={fields.value} onChange={(event) => setFields({ ...fields, value: event.target.value, evidence: '' })}>
        <option value="">Selecciona una decisión</option>
        {options.map(({ value, label }) => <option value={value} key={value}>{label}</option>)}
      </select></label>
      {fields.value === 'ADMIT' && <label>Instante de captura verificado (si se requiere)
        <input value={fields.evidence} placeholder="2026-11-30T12:00:00-06:00" aria-invalid={invalidTime}
          onChange={(event) => setFields({ ...fields, evidence: event.target.value })} />
        <small>Usa una fecha ISO con zona horaria cuando la captura requiera comprobación adicional.</small>
      </label>}
      {fields.value === 'MERGE_FIELDS' && <label>Referencia del corral revisado
        <input value={fields.evidence} aria-invalid={invalidCorral} onChange={(event) => setFields({ ...fields, evidence: event.target.value })} />
        <small>Deja vacío para retirar la asignación.</small>
      </label>}
      <label>Motivo (de 10 a 1000 caracteres)
        <textarea required rows={4} value={fields.reason} onChange={(event) => setFields({ ...fields, reason: event.target.value })} />
      </label>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    {phase === 'refresh' ? <button type="button" onClick={refresh}>Volver a consultar</button> : <button type="submit" disabled={!ready || phase === 'saving'}>
      {phase === 'saving' ? 'Guardando…' : phase === 'retry' ? 'Reintentar la misma resolución' : 'Guardar resolución'}
    </button>}
  </form>
}
