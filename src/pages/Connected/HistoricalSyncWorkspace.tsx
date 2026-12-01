import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { AnimalData, Membership } from '../../api/types'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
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
const dayFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'UTC' })
const validUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const historyDecisions = [{ value: 'ADMIT', label: 'Aceptar la captura' }, { value: 'REJECT', label: 'Rechazar la captura' }]
const keepCurrent = { value: 'KEEP_CURRENT', label: 'Conservar el registro vigente' }
const conflictDecisions = [{ ...keepCurrent, label: 'Conservar el corral vigente' },
  { value: 'ACCEPT_PROPOSED', label: 'Usar el corral de la captura' },
  { value: 'REMOVE_CORRAL', label: 'Retirar la asignación de corral' },
  { value: 'MERGE_FIELDS', label: 'Asignar otro corral con su código' }]
const labels: Record<string, string> = {
  DEATH_CREATE: 'Muerte', ISOLATION_CREATE: 'Aislamiento', MISSING_REPORT_CREATE: 'Animal extraviado',
  ANIMAL_CREATE: 'Alta de animal', REINTEGRATION_CREATE: 'Reintegración',
  ANIMAL_DEATH: 'Muerte', ANIMAL_ISOLATION: 'Aislamiento', ANIMAL_MISSING: 'Animal extraviado', ANIMAL_PURCHASE: 'Alta de animal',
  ANIMAL_REINTEGRATION: 'Reintegración', BIRTH_CREATE: 'Parto', BIRTH_REVIEW: 'Parto en revisión', CORRAL_ASSIGNMENT: 'Asignación de corral',
  FINANCIAL_ENTRY_CREATE: 'Ingreso o gasto', TREATMENT_CREATE: 'Tratamiento', TREATMENT_BATCH_CREATE: 'Tratamiento por lote',
  WEANING_CREATE: 'Destete', WEIGHT_CREATE: 'Pesaje',
}
const statuses: Record<string, string> = {
  CONFIRMED: 'Se guardó el registro.', EVIDENCE_PENDING: 'Se guardó la captura. Quedan archivos por adjuntar.',
  UNDER_REVIEW: 'La captura quedó pendiente de otra revisión.', REJECTED: 'Se descartó la captura.',
}
const conflictReasons: Record<string, string> = {
  FUTURE_BASE_VERSION: 'La captura se hizo con una versión más reciente que la disponible.',
  OVERLAPPING_FIELDS: 'El mismo dato cambió mientras la captura estaba pendiente de envío.',
  INCOMPLETE_VERSION_HISTORY: 'No hay historial suficiente para comparar los cambios automáticamente.',
  PROTECTED_EVENT: 'La captura afecta un registro que requiere revisión antes de cambiarse.',
  BUSINESS_RULE: 'Se necesita revisar la información antes de guardar el cambio.',
}

function canReview(membership: Membership) {
  return membership.scope_type === 'RANCH' && membership.profile === 'OWNER' && Array.isArray(membership.permissions) &&
    (membership.permissions.includes('animal.edit_direct') || membership.permissions.includes('finance.authorize'))
}

function formatDate(value: string) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return 'Sin fecha registrada'
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? dayFormat.format(date) : dateFormat.format(date)
}

function CaptureAnimal({ ranchId, animalId }: { ranchId: string; animalId: string }) {
  const animal = useResource<AnimalData>(`/ranches/${encodeURIComponent(ranchId)}/animals/${encodeURIComponent(animalId)}/`)
  return <div><dt>Animal</dt><dd>{animal.loading ? 'Consultando el folio…' : animal.result?.data.folio || 'Folio no disponible'}</dd></div>
}

export function HistoricalSyncWorkspace() {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const ranches = [...new Map((session.user?.memberships ?? []).filter(canReview).map((item) => [item.scope_id, item])).values()]
  return <main id="revision-sincronizacion" className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Capturas por revisar</h1>
      <p>Revisa los registros enviados desde el celular que requieren una decisión antes de quedar en el rancho.</p></div></header>
    {ranches.length ? <RanchSelection key={`${session.user?.id}:${session.generation}`} ranches={ranches} /> :
      <p>Esta sección está disponible para propietarios con permiso para revisar capturas de su rancho.</p>}
  </main>
}

function RanchSelection({ ranches }: { ranches: Membership[] }) {
  const [ranchId, setRanchId] = useState(() => ranches.length === 1 ? ranches[0].scope_id : '')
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
        <button type="button" aria-pressed={view === 'conflicts'} onClick={() => setView('conflicts')}>Cambios en conflicto</button>
      </div>
      {view === 'history' ? <HistoryQueue key={ranch.scope_id} ranch={ranch} /> : <ConflictQueue key={ranch.scope_id} ranch={ranch} />}
    </>}
  </>
}

function HistoryQueue({ ranch }: { ranch: Membership }) {
  const ranchId = ranch.scope_id
  const { user } = useSession()
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [selectedId, setSelectedId] = useState('')
  const [notice, setNotice] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const resource = useResource<HistoricalReview[]>(`/sync/reviews/?ranch_id=${encodeURIComponent(ranchId)}&page=${page}&page_size=25`, revision)
  const selected = resource.result?.data.find(({ review_id }) => review_id === selectedId)
  const members = useResource<{ user_id: string; nombre?: string | null }[]>(selected && ranch.permissions.includes('vinculo.read')
    ? `/ranches/${encodeURIComponent(ranchId)}/members/?status=ACTIVE&page_size=100` : undefined)
  function personName(personId: string) {
    if (personId === user?.id) return user.nombre
    return members.result?.data.find((member) => member.user_id === personId)?.nombre
  }
  const responsibleId = selected?.payload.responsable_id
  const responsible = typeof responsibleId === 'string' && responsibleId !== selected?.author_id ? personName(responsibleId) : undefined
  useEffect(() => { if (selectedId) heading.current?.focus() }, [selectedId])
  const refresh = () => { setSelectedId(''); setPage(1); setRevision((value) => value + 1) }
  return <>
    {notice && <p role="status">{notice}</p>}
    <ResourceState {...resource} retry={refresh} />
    {resource.result && <>
      <RanchTable label="Capturas históricas pendientes" columns={['Registro', 'Fecha del hecho', 'Recibida', 'Acción']}
        rows={resource.result.data.map((row) => ({ id: row.review_id, cells: [labels[row.kind] ?? 'Captura del rancho',
          formatDate(row.fecha_efectiva), formatDate(row.received_at),
          <button key="review" className={ui.textAction} type="button" aria-expanded={row.review_id === selectedId} onClick={(event) => {
            trigger.current = event.currentTarget
            setSelectedId(row.review_id); setNotice('')
          }}>Revisar captura</button>] }))} />
      <Pager pagination={resource.result.meta.pagination} onPage={(next) => { setSelectedId(''); setPage(next) }} />
    </>}
    {selected && <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="historical-sync-detail">
      <h2 id="historical-sync-detail" ref={heading} tabIndex={-1}>{labels[selected.kind] ?? 'Captura del rancho'}</h2>
      <dl className={styles.facts}>
        <div><dt>Capturó</dt><dd>{personName(selected.author_id) || (members.loading ? 'Consultando el nombre…' : 'Nombre no disponible')}</dd></div>
        {responsible && <div><dt>Responsable del registro</dt><dd>{responsible}</dd></div>}
        {selected.resource_id && selected.resource_id !== ranchId && <CaptureAnimal ranchId={ranchId} animalId={selected.resource_id} />}
        <div><dt>Fecha del hecho</dt><dd>{formatDate(selected.fecha_efectiva)}</dd></div>
        <div><dt>Recibida</dt><dd>{formatDate(selected.received_at)}</dd></div>
        {selected.capture_context?.declared_at && <div><dt>Fecha y hora declaradas</dt><dd>{formatDate(selected.capture_context.declared_at)}</dd></div>}
        {selected.capture_context?.server_reference_at && <div><dt>Fecha y hora de referencia</dt><dd>{formatDate(selected.capture_context.server_reference_at)}</dd></div>}
        {selected.capture_context?.time_confidence && <div><dt>Verificación de la hora</dt>
          <dd>{selected.capture_context.time_confidence === 'CONTRASTABLE' ? 'La hora se puede contrastar' : 'La hora requiere comprobación'}</dd></div>}
      </dl>
      <RecordFields title="Datos de la captura" fields={selected.payload} />
      <SyncDecision key={`${selected.review_id}:${selected.version}`} path={`/sync/reviews/${encodeURIComponent(selected.review_id)}/resolve/`}
        version={selected.version} options={historyDecisions} kind="history" identify={(data) => data.review_id === selected.review_id}
        refresh={refresh} onResolved={(status) => { setNotice(statuses[status] ?? 'Se guardó la decisión.'); refresh() }} />
      <TechnicalReferences fields={{ ...selected.payload, autor_id: selected.author_id, animal_id: selected.resource_id !== ranchId ? selected.resource_id : null }} />
      <button type="button" className={ui.textAction} onClick={() => { trigger.current?.focus(); setSelectedId('') }}>Cerrar captura</button>
    </section>}
  </>
}

function ConflictQueue({ ranch }: { ranch: Membership }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [selectedId, setSelectedId] = useState('')
  const [notice, setNotice] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const resource = useResource<SyncConflict[]>(`/sync/conflicts/?ranch_id=${encodeURIComponent(ranch.scope_id)}&page=${page}&page_size=25`, revision)
  const inRanch = resource.result?.data.filter((row) => row.ranch_id === ranch.scope_id)
  const selected = inRanch?.find(({ conflict_id }) => conflict_id === selectedId)
  const details = selected?.conflict
  const resourceVersion = details?.current_version ?? undefined
  const corral = selected?.kind === 'CORRAL_ASSIGNMENT' && ranch.permissions.includes('animal.edit_direct')
  const finance = selected?.kind === 'FINANCIAL_ENTRY_CREATE' && ranch.permissions.includes('finance.authorize')
  const canApplyCorral = corral && resourceVersion && ranch.permissions.includes('animal.capture')
  const options = canApplyCorral ? conflictDecisions : corral || finance ? [keepCurrent] : []
  useEffect(() => { if (selectedId) heading.current?.focus() }, [selectedId])
  const refresh = () => { setSelectedId(''); setPage(1); setRevision((value) => value + 1) }
  return <>
    {notice && <p role="status">{notice}</p>}
    <ResourceState {...resource} retry={refresh} />
    {inRanch && <>
      <RanchTable label="Cambios en conflicto" columns={['Registro', 'Recibido', 'Acción']}
        rows={inRanch.map((row) => ({ id: row.conflict_id, cells: [labels[row.kind] ?? 'Registro del rancho', formatDate(row.received_at),
          <button type="button" key="detail" className={ui.textAction} aria-expanded={row.conflict_id === selectedId} onClick={(event) => {
            trigger.current = event.currentTarget
            setSelectedId(row.conflict_id); setNotice('')
          }}>Ver conflicto</button>] }))} />
      <Pager pagination={resource.result?.meta.pagination} onPage={(next) => { setSelectedId(''); setPage(next) }} />
    </>}
    {selected && <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="sync-conflict-detail">
      <h2 id="sync-conflict-detail" ref={heading} tabIndex={-1}>{labels[selected.kind] ?? 'Registro del rancho'}</h2>
      <dl className={styles.facts}>
        {selected.kind === 'CORRAL_ASSIGNMENT' && selected.resource_id && <CaptureAnimal ranchId={ranch.scope_id} animalId={selected.resource_id} />}
        <div><dt>Recibido</dt><dd>{formatDate(selected.received_at)}</dd></div>
        <div><dt>Por qué requiere revisión</dt><dd>{(details?.reason && conflictReasons[details.reason]) || 'El cambio se debe revisar antes de aplicarlo.'}</dd></div>
      </dl>
      <RecordFields title="Registro vigente" fields={details?.current_values} />
      <RecordFields title="Propuesta recibida" fields={details?.proposed_values} />
      {options.length ? <SyncDecision key={`${selected.conflict_id}:${selected.version}:${resourceVersion}`} kind="conflict"
        path={`/sync/conflicts/${encodeURIComponent(selected.conflict_id)}/resolve/`} version={selected.version} resourceVersion={resourceVersion}
        options={options} identify={(data) => data.operation_id === selected.operation_id} refresh={refresh}
        onResolved={(status) => { setNotice(statuses[status] ?? 'Se guardó la decisión.'); refresh() }} /> :
        <p>Este cambio debe revisarse en la sección donde se registró.</p>}
      {details && <TechnicalReferences fields={{ vigente: details.current_values, propuesto: details.proposed_values }} />}
      <button type="button" className={ui.textAction} onClick={() => { trigger.current?.focus(); setSelectedId('') }}>Cerrar conflicto</button>
    </section>}
  </>
}

const fieldNames: Record<string, string> = {
  fecha_efectiva: 'Fecha del hecho', fecha_hecho: 'Fecha del movimiento', hora_efectiva: 'Hora del hecho', fecha_ingreso: 'Fecha de ingreso',
  fecha_nacimiento: 'Fecha de nacimiento', fecha_estimacion: 'Fecha de estimación de edad', fecha_peso: 'Fecha del pesaje', fecha_pago: 'Fecha de pago',
  motivo_ingreso: 'Motivo de ingreso', motivo_historico: 'Motivo del registro tardío', motivo_sin_gestacion: 'Motivo del parto sin gestación registrada',
  peso_kg: 'Peso (kg)', peso_actual_kg: 'Peso al ingreso (kg)', peso_nacimiento_kg: 'Peso al nacer (kg)', edad_anios: 'Edad (años)', edad_meses: 'Edad (meses)',
  crias: 'Crías', raza_codigo: 'Raza', color_codigo: 'Color', estado_pago: 'Estado del pago', categoria_codigo: 'Categoría',
  importe_mxn: 'Importe (MXN)', descripcion: 'Descripción', proxima_fecha: 'Próxima aplicación', via: 'Vía de aplicación',
  retiro_carne_dias: 'Retiro de carne (días)', retiro_leche_dias: 'Retiro de leche (días)', situacion_lactancia: 'Situación de lactancia',
  condicion_nacimiento: 'Condición al nacer', cantidad_extra_confirmada: 'Cantidad de crías confirmada',
  valor_extraordinario_confirmado: 'Peso extraordinario confirmado', is_proposal: 'Propuesta de movimiento', hito: 'Etapa del pesaje',
  animal_ids: 'Animales incluidos', excluded_animal_ids: 'Animales excluidos', evidence_ids: 'Archivos de evidencia',
  corral_id: 'Corral', autor_id: 'Persona que capturó', responsable_id: 'Responsable', propietario_id: 'Propietario',
  producto_id: 'Producto', animal_id: 'Animal', madre_id: 'Madre', gestacion_id: 'Gestación', comprobante_id: 'Comprobante',
  lote_id: 'Lote', movement_id: 'Movimiento', productive_fact_id: 'Hecho productivo', reservation_id: 'Reserva de folio',
}
const fieldValues: Record<string, string> = {
  MALE: 'Macho', FEMALE: 'Hembra', UNDETERMINED: 'Por determinar', LIVE: 'Viva', STILLBORN: 'Nació muerta',
  PURCHASE: 'Compra', DONATION: 'Donación', REGULARIZATION: 'Regularización', INCOME: 'Ingreso', EXPENSE: 'Gasto',
  PENDING: 'Pendiente', PAID: 'Pagado', NURSING: 'En lactancia', ENDED_BY_WEANING: 'Lactancia terminada por destete',
  NO_ACTIVE_OFFSPRING_REVIEW: 'Sin crías con revisión pendiente', NO_CYCLE: 'Sin ciclo de lactancia',
}
const referenceKey = /(?:^id$|_ids?$)/
const opaqueId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

function fieldName(key: string) {
  return fieldNames[key] ?? `${key.charAt(0).toUpperCase()}${key.slice(1).replaceAll('_', ' ')}`
}

function fieldValue(key: string, value: unknown): ReactNode {
  if (key === 'corral_id') return value ? 'Con corral asignado' : 'Sin corral asignado'
  if (value == null || value === '') return 'Sin registrar'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (Array.isArray(value)) {
    if (!value.length) return 'Ninguno'
    if (referenceKey.test(key) && value.every((item) => typeof item !== 'object')) return value.length
    return <details><summary>Ver elementos ({value.length})</summary><ol>
      {value.map((item, index) => <li key={index}>{fieldValue(key, item)}</li>)}
    </ol></details>
  }
  if (typeof value === 'object') return <FieldList fields={value as Record<string, unknown>} />
  if (typeof value === 'string') {
    if (opaqueId.test(value)) return 'Referencia disponible en datos de soporte'
    if ((key.startsWith('fecha_') || key === 'proxima_fecha') && /^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value)
    if (key.endsWith('_codigo')) return value.replaceAll('_', ' ')
    if (['sexo', 'condicion_nacimiento', 'motivo_ingreso', 'tipo', 'estado_pago', 'situacion_lactancia'].includes(key)) {
      return fieldValues[value] ?? value.replaceAll('_', ' ').toLocaleLowerCase('es-MX')
    }
  }
  return String(value)
}

function FieldList({ fields }: { fields: Record<string, unknown> }) {
  const visible = Object.entries(fields).filter(([key, value]) => !key.includes('version') &&
    (!referenceKey.test(key) || key === 'corral_id' || Array.isArray(value)))
  if (!visible.length) return <p>Sin otros datos registrados.</p>
  return <dl className={styles.facts}>{visible.map(([key, value]) => <div key={key}><dt>{fieldName(key)}</dt>
    <dd>{fieldValue(key, value)}</dd></div>)}</dl>
}

function RecordFields({ title, fields }: { title: string; fields?: Record<string, unknown> }) {
  if (!fields || !Object.keys(fields).length) return null
  return <section><h3>{title}</h3><FieldList fields={fields} /></section>
}

function collectReferences(value: unknown, path: string[] = []): [string, string][] {
  if (typeof value === 'string') return opaqueId.test(value) ? [[path.join(' · '), value]] : []
  if (Array.isArray(value)) return value.flatMap((entry, index) => collectReferences(entry, [...path, String(index + 1)]))
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, entry]) => collectReferences(entry, [...path, fieldName(key)]))
}

function TechnicalReferences({ fields }: { fields: Record<string, unknown> }) {
  const [open, setOpen] = useState(false)
  const references = open ? collectReferences(fields) : []
  return <details onToggle={(event) => setOpen(event.currentTarget.open)}><summary>Referencias para soporte</summary>
    {open && (references.length ? <dl className={styles.facts}>{references.map(([label, value]) => <div key={`${label}:${value}`}>
      <dt>{label}</dt><dd>{value}</dd></div>)}</dl> : <p>Esta captura no tiene referencias adicionales.</p>)}
  </details>
}

function buildBody(fields: DecisionFields, version: number, kind: 'history' | 'conflict', resourceVersion?: number): WritePayload {
  const common = { operation_id: crypto.randomUUID(), base_version: version, reason: fields.reason.trim() }
  if (kind === 'history') return { ...common, decision: fields.value,
    ...(fields.value === 'ADMIT' && fields.evidence ? { verified_capture_at: new Date(fields.evidence).toISOString() } : {}) }
  if (fields.value === 'REMOVE_CORRAL') return { ...common, action: 'MERGE_FIELDS', resource_version: resourceVersion, fields: { corral_id: null } }
  return { ...common, action: fields.value,
    ...(fields.value !== 'KEEP_CURRENT' ? { resource_version: resourceVersion } : {}),
    ...(fields.value === 'MERGE_FIELDS' ? { fields: { corral_id: fields.evidence.trim().toLowerCase() } } : {}) }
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
  const invalidTime = fields.value === 'ADMIT' && Boolean(evidence) && !Number.isFinite(Date.parse(evidence))
  const invalidCorral = fields.value === 'MERGE_FIELDS' && !validUuid.test(evidence)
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
      {fields.value === 'ADMIT' && <label>Fecha y hora de captura comprobadas (si se requieren)
        <input type="datetime-local" step="1" value={fields.evidence} aria-invalid={invalidTime}
          onChange={(event) => setFields({ ...fields, evidence: event.target.value })} />
        <small>Indica la fecha y hora según la zona horaria de este dispositivo.</small>
      </label>}
      {fields.value === 'MERGE_FIELDS' && <label>Código del otro corral
        <input required value={fields.evidence} aria-invalid={Boolean(evidence) && invalidCorral} onChange={(event) => setFields({ ...fields, evidence: event.target.value })} />
        <small>Usa el código que te indique soporte.</small>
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
