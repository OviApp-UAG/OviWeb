import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import type { Membership } from '../../api/types'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { requestDate } from '../Requests/affiliationRequests'
import styles from './Connected.module.css'
import { Pager, ResourceState } from './ResourceState'

const statusNames = { PENDING: 'Pendiente', ACTIVE: 'Activa', REJECTED: 'Rechazada',
  WITHDRAWAL_PENDING: 'Baja en trámite', ENDED: 'Finalizada' } as const
const optionalSections = { HEALTH: 'Sanidad', FINANCE: 'Finanzas' } as const
const allowedGrants = new Set(['ranch.read', 'affiliation.request', 'affiliation.request_withdrawal'])

type DirectoryEntry = { id: string; nombre: string }
type Affiliation = { id: string; ranch_id: string; association_id: string; version: number; status: keyof typeof statusNames;
  requested_at: string; withdrawal_due_at: string | null; ended_at: string | null; shared_sections: string[] }

function publishedTerms() {
  const version = import.meta.env.VITE_AFFILIATION_TERMS_VERSION?.trim()
  if (!version || version.length > 32) return
  try {
    const url = new URL(import.meta.env.VITE_AFFILIATION_TERMS_URL ?? '', window.location.origin)
    if (!import.meta.env.VITE_AFFILIATION_TERMS_URL?.trim() || url.username || url.password) return
    if (url.protocol === 'https:' || url.origin === window.location.origin && url.protocol === 'http:') return { version, url: url.href }
  } catch { /* La URL se configura al publicar las condiciones. */ }
}

export function OwnAffiliations() {
  const { phase, user, generation } = useSession()
  const [ranchId, setRanchId] = useState('')
  if (phase !== 'authenticated') return null
  const ranches = user?.memberships.filter((item) => item.profile === 'OWNER' && item.scope_type === 'RANCH' &&
    Array.isArray(item.permissions) && item.permissions.some((grant) => allowedGrants.has(grant))) ?? []
  const ranch = ranches.find(({ scope_id }) => scope_id === ranchId)
  return <main id="afiliaciones-propias" className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Afiliaciones de mis ranchos</h1><p>Consulta el historial y tramita afiliaciones como propietario.</p></div></header>
    <nav className={ui.sectionNav} aria-label="Afiliaciones">
      <a href="#afiliaciones">Incorporaciones</a><a href="#afiliaciones/bajas">Bajas</a>
      <a href="#afiliaciones/propias" aria-current="page">Mis ranchos</a>
    </nav>
    {ranches.length ? <div className={styles.fields}><label>Rancho
      <select value={ranch ? ranchId : ''} onChange={(event) => setRanchId(event.target.value)}>
        <option value="">Selecciona un rancho</option>
        {ranches.map((item) => <option key={item.id} value={item.scope_id}>{item.scope_name}</option>)}
      </select></label></div> : <p>Tu cuenta no tiene un vínculo directo de propietario para consultar o tramitar afiliaciones.</p>}
    {ranch && <RanchAffiliations key={`${user?.id}:${generation}:${ranchId}`} ranch={ranch}
      names={new Map(user?.memberships.filter((item) => item.scope_type === 'ASSOCIATION').map((item) => [item.scope_id, item.scope_name]))} />}
  </main>
}

function RanchAffiliations({ ranch, names }: { ranch: Membership; names: Map<string, string> }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [withdrawingId, setWithdrawingId] = useState('')
  const [receipt, setReceipt] = useState('')
  const base = `/ranches/${encodeURIComponent(ranch.scope_id)}/affiliations/`
  const history = useResource<Affiliation[]>(ranch.permissions.includes('ranch.read') ? `${base}?page=${page}&page_size=25` : undefined, revision)
  const rows = history.result?.data.filter((row) => row.ranch_id === ranch.scope_id)
  const withdrawing = rows?.find((row) => row.id === withdrawingId && row.status === 'ACTIVE')
  const refresh = () => { setWithdrawingId(''); setPage(1); setRevision((value) => value + 1) }
  const saved = (notice: string) => { setReceipt(notice); refresh() }

  return <>
    {receipt && <p role="status">{receipt}</p>}
    {ranch.permissions.includes('affiliation.request') && <RequestAffiliation path={base} ranchId={ranch.scope_id} onSaved={saved} />}
    <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="own-affiliation-history">
      <h2 id="own-affiliation-history">Historial de afiliaciones</h2>
      {!ranch.permissions.includes('ranch.read') && <p>Tu perfil de propietario requiere permiso de lectura del rancho para consultar su historial.</p>}
      <ResourceState {...history} retry={refresh} />
      {rows && <><RanchTable label="Afiliaciones del rancho" columns={['Asociación', 'Estado', 'Solicitud', 'Secciones opcionales', 'Fecha de baja', 'Acción']}
        rows={rows.map((row) => {
          const endDate = row.ended_at ?? row.withdrawal_due_at
          const optional = Object.entries(optionalSections).filter(([code]) => row.shared_sections.includes(code)).map(([, label]) => label)
          return { id: row.id, cells: [names.get(row.association_id) ?? row.association_id,
            statusNames[row.status] ?? row.status, requestDate(row.requested_at), optional.join(', ') || 'Ninguna',
            endDate ? `${row.ended_at ? '' : 'Prevista · '}${requestDate(endDate)}` : '—',
            row.status === 'ACTIVE' && ranch.permissions.includes('affiliation.request_withdrawal') ?
              <button type="button" className={ui.textAction} key="withdraw" onClick={() => setWithdrawingId(row.id)}>Solicitar baja</button> : '—'] }
        })} />
        <Pager pagination={history.result?.meta.pagination} onPage={(next) => { setWithdrawingId(''); setPage(next) }} /></>}
      {withdrawing && <WithdrawAffiliation key={`${withdrawing.id}:${withdrawing.version}`} path={base} item={withdrawing}
        onSaved={saved} close={() => setWithdrawingId('')} refresh={refresh} />}
    </section>
  </>
}

function RequestAffiliation({ path, ranchId, onSaved }: { path: string; ranchId: string; onSaved: (notice: string) => void }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [search, setSearch] = useState('')
  const [name, setName] = useState('')
  const [selected, setSelected] = useState<DirectoryEntry>()
  const [accepted, setAccepted] = useState(false)
  const terms = publishedTerms()
  const params = new URLSearchParams({ page: String(page), page_size: '25' })
  if (name) params.set('nombre', name)
  const directory = useResource<DirectoryEntry[]>(`/associations/?${params}`, revision)
  const mutation = useAffiliationCommand()

  function request(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || !accepted || !terms) return
    const sections = new FormData(event.currentTarget).getAll('shared_sections')
    void mutation.submit<{ id: string; ranch_id: string; association_id: string }>(path, {
      association_id: selected.id, shared_sections: sections, terms_version: terms.version, terms_accepted: true,
    }, (result) => {
      if (!result?.id || result.ranch_id !== ranchId || result.association_id !== selected.id) throw new ApiError(502, 'No se pudo comprobar el acuse de la solicitud.')
      setSelected(undefined); setAccepted(false); onSaved(`Solicitud de afiliación recibida. Folio ${result.id}.`)
    })
  }

  return <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="own-association-directory">
    <h2 id="own-association-directory">Directorio de asociaciones</h2>
    <form className={styles.fields} onSubmit={(event) => { event.preventDefault(); setName(search.trim()); setPage(1) }}>
      <label>Nombre<input type="search" maxLength={120} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <button disabled={search.trim().length === 1}>Buscar asociaciones</button>
    </form>
    <ResourceState {...directory} retry={() => setRevision((value) => value + 1)} />
    {directory.result && <><RanchTable label="Asociaciones disponibles" columns={terms ? ['Asociación', 'Acción'] : ['Asociación']}
      rows={directory.result.data.map((row) => ({ id: row.id, cells: terms ? [row.nombre,
        <button type="button" className={ui.textAction} key="select" disabled={mutation.busy} onClick={() => {
          setSelected(row); setAccepted(false); mutation.reset()
        }}>Seleccionar</button>] : [row.nombre] }))} />
      <Pager pagination={directory.result.meta.pagination} onPage={setPage} /></>}
    {!terms && <p>Las solicitudes de alta estarán disponibles en cuanto se publiquen las condiciones de afiliación.</p>}
    {selected && terms && <form key={selected.id} className={styles.fields} onSubmit={request} aria-label="Solicitud de afiliación">
      <fieldset disabled={mutation.busy}><legend>Solicitar afiliación a {selected.nombre}</legend>
        <p>El expediente básico incluye identificación, inventario, partos, filiación y trámites.</p>
        <p>Secciones opcionales</p>
        {Object.entries(optionalSections).map(([value, label]) => <label key={value}><input name="shared_sections" type="checkbox" value={value} />{label}</label>)}
        <label><input type="checkbox" checked={accepted} required onChange={(event) => setAccepted(event.target.checked)} />
          <span>Acepto las <a href={terms.url} target="_blank" rel="noreferrer">condiciones de afiliación, versión {terms.version}</a>.</span></label>
        <button disabled={!accepted || mutation.busy}>{mutation.busy ? 'Enviando…' : 'Solicitar afiliación'}</button>
      </fieldset>
      {mutation.error && <p role="alert">{mutation.error}</p>}
    </form>}
  </section>
}

function WithdrawAffiliation({ item, path, onSaved, close, refresh }: { item: Affiliation; path: string;
  onSaved: (notice: string) => void; close: () => void; refresh: () => void }) {
  const [reason, setReason] = useState('')
  const mutation = useAffiliationCommand()
  const valid = Array.from(reason.trim()).length >= 10 && Array.from(reason.trim()).length <= 1000
  return <form className={styles.fields} aria-label="Solicitud de baja" onSubmit={(event) => {
    event.preventDefault()
    if (!valid || mutation.conflict) return
    void mutation.submit<{ withdrawal_request_id: string; resource: Affiliation }>(`${path}${encodeURIComponent(item.id)}/withdraw/`, {
      base_version: item.version, motivo: reason.trim(),
    }, (result) => {
      if (!result?.withdrawal_request_id || result.resource?.id !== item.id || result.resource.ranch_id !== item.ranch_id) {
        throw new ApiError(502, 'No se pudo comprobar el acuse de la solicitud de baja.')
      }
      onSaved(`Solicitud de baja recibida. Folio ${result.withdrawal_request_id}.`)
    })
  }}>
    <label>Motivo de la baja<textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3}
      required disabled={mutation.busy || mutation.conflict} /></label>
    <p>Indica un motivo de 10 a 1000 caracteres.</p>
    {mutation.conflict ? <button type="button" onClick={refresh}>Actualizar afiliación</button> :
      <button disabled={!valid || mutation.busy}>{mutation.busy ? 'Enviando…' : 'Enviar solicitud de baja'}</button>}
    <button type="button" disabled={mutation.busy} onClick={close}>Cerrar</button>
    {mutation.error && <p role="alert">{mutation.error}</p>}
  </form>
}

function useAffiliationCommand() {
  const [state, setState] = useState<{ busy?: boolean; error?: string; conflict?: boolean }>({})
  const pending = useRef(false)
  const previous = useRef<{ key: string; id: string }>(undefined)
  async function submit<T>(path: string, payload: Record<string, unknown>, onConfirmed: (result: T) => void) {
    if (pending.current) return
    pending.current = true
    setState({ busy: true })
    try {
      const key = `${path}:${JSON.stringify(payload)}`
      if (previous.current?.key !== key) previous.current = { key, id: crypto.randomUUID() }
      const { data } = await apiSession.request<T>(path, { method: 'POST', body: { ...payload, operation_id: previous.current.id } })
      onConfirmed(data)
      previous.current = undefined
      setState({})
    } catch (cause) {
      if (cause instanceof ApiError && cause.status > 0 && cause.status < 500) previous.current = undefined
      setState({ error: cause instanceof Error ? cause.message : 'No se pudo completar la solicitud.', conflict: cause instanceof ApiError && cause.status === 409 })
    } finally { pending.current = false }
  }
  return { ...state, submit, reset: () => setState({}) }
}
