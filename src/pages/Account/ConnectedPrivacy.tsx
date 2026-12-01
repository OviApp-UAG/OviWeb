import { useEffect, useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import styles from './Account.module.css'

const requestsPath = '/privacy-requests/'
const noticeVersion = import.meta.env.VITE_PRIVACY_NOTICE_VERSION?.trim()
const noticeUrl = import.meta.env.VITE_PRIVACY_NOTICE_URL?.trim()
const publishedNotice = noticeVersion && !noticeVersion.toLowerCase().startsWith('dev-') && noticeUrl && /^https:\/\/[^\s/]+/i.test(noticeUrl)
const requestTypes = {
  ACCESS: 'Consultar mis datos', RECTIFICATION: 'Corregir mis datos', CANCELLATION: 'Solicitar la cancelación de mis datos',
  OPPOSITION: 'Oponerme al uso de mis datos', DISSOCIATION: 'Separar mis datos de mi identidad',
} as const
const decisionLabels = { APPROVED: 'Aprobada', PARTIALLY_APPROVED: 'Aprobada parcialmente', REJECTED: 'Rechazada' } as const
const treatmentLabels = {
  ACCESS_ACCOUNT: 'Acceso a datos de la cuenta', RECTIFY_ACCOUNT: 'Rectificación de datos',
  BLOCK_ACCOUNT: 'Bloqueo de la cuenta', DISSOCIATE_ACCOUNT: 'Disociación',
} as const
const fieldLabels: Record<string, string> = { nombre: 'Nombre', phone: 'Teléfono', email: 'Correo electrónico', credentials: 'Credenciales' }
const accountStatusLabels: Record<string, string> = { ACTIVE: 'Activa', SUSPENDED: 'Suspendida', CLOSED: 'Cerrada', BLOCKED: 'Bloqueada', DISSOCIATED: 'Disociada' }
const formatter = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })

type RequestType = keyof typeof requestTypes
type RequestInput = { operation_id: string; request_type: RequestType; motivo: string }
type PrivacyRequest = {
  id: string
  folio: string
  request_type: RequestType
  status: 'IN_REVIEW' | 'RESOLVED'
  created_at: string
  motivo: string
  resolved_at: string | null
  decision: keyof typeof decisionLabels | null
  resolution_motivo: string | null
  resolution_data: {
    treatment?: keyof typeof treatmentLabels
    fields?: string[]
    account?: { status?: string; nombre?: string; phone?: string | null; email?: string | null; phone_verified?: boolean; email_verified?: boolean }
  }
}

function DateTime({ value }: { value: string }) {
  const date = new Date(value)
  return <time dateTime={value}>{Number.isNaN(date.getTime()) ? value : formatter.format(date)}</time>
}

export function ConnectedPrivacy() {
  const { user, generation, phase } = useSession()
  if (phase !== 'authenticated' || !user) return null
  return <PersonalPrivacy key={`${user.id}:${generation}`} />
}

function PersonalPrivacy() {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string>()
  const [revision, setRevision] = useState(0)
  const [received, setReceived] = useState(false)
  const list = useResource<PrivacyRequest[]>(`${requestsPath}?scope=own&page=${page}&page_size=25`, revision)

  return <div className={styles.grid}>
    <PrivacyRequestForm onCreated={(row) => {
      setReceived(true)
      setPage(1)
      setSelected(row.id)
      setRevision((value) => value + 1)
    }} />
    <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="notice-title">
      <h2 id="notice-title">Aviso de privacidad</h2>
      {publishedNotice
        ? <p><a href={noticeUrl}>Consultar el aviso de privacidad</a></p>
        : <p>El aviso completo y el contacto del responsable están pendientes de publicación.</p>}
    </section>
    <section className={styles.wide} aria-labelledby="privacy-history-title">
      <h2 id="privacy-history-title">Seguimiento de solicitudes</h2>
      {received && <p role="status">Tu solicitud se recibió. Puedes consultar su folio en el detalle.</p>}
      <ResourceState {...list} retry={() => setRevision((value) => value + 1)} />
      {list.result && <>
        <RanchTable label="Seguimiento de solicitudes de privacidad" columns={['Tipo de solicitud', 'Enviada', 'Estado', 'Acción']} rows={list.result.data.map((row) => ({ id: row.id, cells: [
          requestTypes[row.request_type], <DateTime key="date" value={row.created_at} />,
          row.status === 'RESOLVED' ? (row.decision ? decisionLabels[row.decision] : 'Resuelta') : 'En revisión',
          <button key="detail" id={`privacy-request-${row.id}`} type="button" className={ui.textAction} aria-expanded={selected === row.id}
            onClick={() => setSelected((current) => current === row.id ? undefined : row.id)}>{selected === row.id ? 'Ocultar detalle' : 'Ver detalle'}</button>,
        ] }))} />
        <Pager pagination={list.result.meta.pagination} onPage={(next) => { setSelected(undefined); setPage(next) }} />
      </>}
    </section>
    {selected && <PrivacyRequestDetail key={selected} id={selected} close={() => {
      document.getElementById(`privacy-request-${selected}`)?.focus()
      setSelected(undefined)
    }} />}
  </div>
}

function PrivacyRequestForm({ onCreated }: { onCreated: (row: PrivacyRequest) => void }) {
  const [requestType, setRequestType] = useState<RequestType | ''>('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(false)
  const attempt = useRef<RequestInput | undefined>(undefined)

  async function submit() {
    if (pending.current || !requestType) return
    const motivo = reason.trim()
    const length = [...motivo].length
    if (length < 10 || length > 1000) {
      setError('Escribe un motivo de 10 a 1000 caracteres.')
      return
    }
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const body = attempt.current ??= { operation_id: crypto.randomUUID(), request_type: requestType, motivo }
      const { data } = await apiSession.request<PrivacyRequest>(`${requestsPath}?scope=own`, { method: 'POST', body })
      attempt.current = undefined
      setRetry(false)
      setRequestType('')
      setReason('')
      onCreated(data)
    } catch (cause) {
      const uncertain = cause instanceof ApiError && (cause.status === 0 || cause.status >= 500)
      if (!uncertain) attempt.current = undefined
      setRetry(uncertain)
      setError(cause instanceof Error ? cause.message : 'No se pudo enviar la solicitud.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="privacy-request-title">
    <h2 id="privacy-request-title">Nueva solicitud de privacidad</h2>
    <PortalForm action={retry ? 'Reintentar el mismo envío' : 'Enviar solicitud'} submitting={busy} onSubmit={() => void submit()}>
      <label>Tipo de solicitud
        <select value={requestType} required disabled={retry} onChange={(event) => setRequestType(event.target.value as RequestType | '')}>
          <option value="">Selecciona una opción</option>
          {Object.entries(requestTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Motivo (de 10 a 1000 caracteres)
        <textarea rows={3} required value={reason} disabled={retry} onChange={(event) => setReason(event.target.value)} />
      </label>
    </PortalForm>
    {error && <p role="alert">{error}</p>}
  </section>
}

function PrivacyRequestDetail({ id, close }: { id: string; close: () => void }) {
  const [revision, setRevision] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const resource = useResource<PrivacyRequest>(`${requestsPath}${encodeURIComponent(id)}/?scope=own`, revision)
  const row = resource.result?.data
  const account = row?.resolution_data.account
  useEffect(() => { heading.current?.focus() }, [])

  return <section className={`${ui.panel} ${styles.panel} ${styles.wide}`} aria-labelledby="privacy-detail-title">
    <div className={styles.detailBar}>
      <h2 id="privacy-detail-title" ref={heading} tabIndex={-1}>Detalle de la solicitud</h2>
      <button type="button" className={ui.textAction} onClick={close}>Cerrar detalle</button>
    </div>
    <ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {row && <>
      <dl className={styles.profile}>
        <div><dt>Tipo de solicitud</dt><dd>{requestTypes[row.request_type]}</dd></div>
        <div><dt>Recibida</dt><dd><DateTime value={row.created_at} /></dd></div>
        <div><dt>Estado</dt><dd>{row.status === 'RESOLVED' ? 'Resuelta' : 'En revisión'}</dd></div>
        <div><dt>Folio de atención</dt><dd>{row.folio}</dd></div>
      </dl>
      <div><h3>Motivo</h3><p className={styles.description}>{row.motivo}</p></div>
      {row.status === 'RESOLVED' && <div>
        <h3>Resolución</h3>
        <dl className={styles.profile}>
          {row.decision && <div><dt>Decisión</dt><dd>{decisionLabels[row.decision]}</dd></div>}
          {row.resolved_at && <div><dt>Fecha</dt><dd><DateTime value={row.resolved_at} /></dd></div>}
          {row.resolution_data.treatment && <div><dt>Tratamiento</dt><dd>{treatmentLabels[row.resolution_data.treatment]}</dd></div>}
          {Boolean(row.resolution_data.fields?.length) && <div><dt>Datos incluidos</dt><dd>{[...new Set(row.resolution_data.fields?.map((field) => fieldLabels[field] ?? 'Otros datos de la cuenta'))].join(', ')}</dd></div>}
        </dl>
        {row.resolution_motivo && <p className={styles.description}>{row.resolution_motivo}</p>}
        {account && <dl className={styles.profile}>
          {account.status && accountStatusLabels[account.status] && <div><dt>Estado de la cuenta</dt><dd>{accountStatusLabels[account.status]}</dd></div>}
          {account.nombre !== undefined && <div><dt>Nombre</dt><dd>{account.nombre || 'Sin registrar'}</dd></div>}
          {account.email !== undefined && <div><dt>Correo electrónico</dt><dd>{account.email || 'Sin registrar'}{account.email_verified ? ' · Verificado' : ''}</dd></div>}
          {account.phone !== undefined && <div><dt>Teléfono</dt><dd>{account.phone || 'Sin registrar'}{account.phone_verified ? ' · Verificado' : ''}</dd></div>}
        </dl>}
      </div>}
    </>}
  </section>
}
