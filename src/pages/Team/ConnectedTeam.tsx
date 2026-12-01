import { useEffect, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { Membership, RanchData } from '../../api/types'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { TeamOperation } from './TeamOperation'
import type { TeamCommand } from './TeamOperation'
import styles from './Team.module.css'

const profiles = {
  ASSOCIATION_ADMIN: 'Administrador', EVALUATOR: 'Técnico evaluador', ASSOCIATION_VETERINARIAN: 'Veterinario institucional',
} as const
type Profile = keyof typeof profiles
const statuses: Record<string, string> = {
  ACTIVE: 'Activo', REVOKED: 'Revocado', PENDING: 'Pendiente', ACCEPTED: 'Aceptada', REJECTED: 'Rechazada', CANCELLED: 'Cancelada', EXPIRED: 'Caducada',
}
type Entry = { id: string; version: number; profile: Profile; status: string; permissions: string[]; ranch_ids: string[]; created_at: string }
type Member = Entry & { user_id: string; valid_from: string; valid_until: string | null }
type Invitation = Entry & { association_id: string; expires_at: string }
type ProfileLimit = { code: Profile; version: string; permissions: string[]; requires_professional_accreditation: boolean }
type Edit = { type: 'invite' } | { type: 'resend' | 'cancel'; target: Invitation } | { type: 'assign' | 'revoke'; target: Member }

const titles = { invite: 'Invitar integrante', resend: 'Reenviar invitación', cancel: 'Cancelar invitación', assign: 'Asignar ranchos', revoke: 'Revocar acceso' }
const messages = { invite: 'Invitación creada.', resend: 'Invitación reenviada.', cancel: 'Invitación cancelada.', assign: 'Asignaciones actualizadas.', revoke: 'Acceso revocado.' }
const dates = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })

function formatDate(date: string) {
  const parsed = new Date(date)
  return Number.isNaN(parsed.getTime()) ? '—' : <time dateTime={date}>{dates.format(parsed)}</time>
}

function teamPath(id: string) {
  return `/associations/${encodeURIComponent(id)}`
}

function assignedRanches(ids: string[]) {
  return ids.length ? <details><summary>{ids.length} ranchos</summary><ul>{ids.map((id) => <li key={id}>{id}</li>)}</ul></details> : '—'
}

function grants(permissions: string[]) {
  const codes = Array.isArray(permissions) ? [...new Set(permissions.filter((permission) => typeof permission === 'string'))] : []
  return codes.length ? <details className={styles.invitationPermissions}><summary>Ver permisos ({codes.length})</summary>
    <ul>{codes.map((permission) => <li key={permission}>{permission}</li>)}</ul></details> : 'Sin permisos'
}

function statusBadge(status: string) {
  const label = statuses[status] ?? status
  return <span className={styles.status} data-status={label}>{label}</span>
}

function canAssign(member: Member) {
  const now = Date.now()
  return (member.profile === 'EVALUATOR' || member.profile === 'ASSOCIATION_VETERINARIAN') &&
    Date.parse(member.valid_from) <= now && (!member.valid_until || Date.parse(member.valid_until) > now)
}

export function ConnectedTeam({ associationId, showInvitations }: { associationId?: string; showInvitations: boolean }) {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const membership = session.user?.memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === associationId &&
    item.profile === 'ASSOCIATION_ADMIN' && Array.isArray(item.permissions))
  return <main className={ui.page} id="equipo" tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Equipo y asignaciones</h1><p>Integrantes, permisos e invitaciones de la asociación activa.</p></div></header>
    <nav className={styles.tabs} aria-label="Secciones de equipo">
      <a href="#equipo" aria-current={!showInvitations ? 'page' : undefined}>Integrantes</a>
      <a href="#equipo/invitaciones" aria-current={showInvitations ? 'page' : undefined}>Invitaciones</a>
    </nav>
    {associationId && membership ? <AssociationTeam key={`${session.user?.id}:${session.generation}:${associationId}:${showInvitations}`}
      associationId={associationId} showInvitations={showInvitations} membership={membership} userId={session.user?.id} /> :
      <p>{associationId ? 'Tu cuenta no puede administrar el equipo de esta asociación.' : 'Selecciona una asociación para consultar su equipo.'}</p>}
  </main>
}

function AssociationTeam({ associationId, showInvitations, membership, userId }: {
  associationId: string; showInvitations: boolean; membership: Membership; userId?: string
}) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [edit, setEdit] = useState<Edit>()
  const [message, setMessage] = useState('')
  const canRead = membership.permissions.includes('vinculo.read')
  const canManage = membership.permissions.includes('vinculo.manage_institutional_members')
  const canReadTab = showInvitations ? canManage : canRead
  const path = teamPath(associationId)
  const invitations = useResource<Invitation[]>(showInvitations && canReadTab ? `${path}/member-invitations/?page=${page}` : undefined, revision)
  const members = useResource<Member[]>(!showInvitations && canReadTab ? `${path}/members/?page=${page}` : undefined, revision)
  const refresh = () => {
    setEdit(undefined)
    setPage(1)
    setRevision((value) => value + 1)
  }

  return <section className={styles.section} aria-label={showInvitations ? 'Invitaciones' : 'Integrantes'}>
    {canManage && <button className={styles.invite} type="button" aria-haspopup="dialog"
      onClick={() => { setMessage(''); setEdit({ type: 'invite' }) }}>Invitar integrante</button>}
    {message && <p className={styles.feedback} role="status">{message}</p>}
    {!canReadTab && <p>Tu cuenta no tiene permiso para consultar esta sección.</p>}
    <ResourceState {...(showInvitations ? invitations : members)} retry={refresh} />
    {invitations.result && <>
      <RanchTable label="Invitaciones enviadas por tu cuenta" columns={['Referencia', 'Perfil', 'Ranchos asignados', 'Permisos', 'Creada', 'Vence', 'Estado', 'Acciones']}
        rows={invitations.result.data.filter((item) => item.association_id === associationId).map((item) => ({ id: item.id, cells: [
          item.id, profiles[item.profile] ?? item.profile, assignedRanches(item.ranch_ids), grants(item.permissions),
          formatDate(item.created_at), formatDate(item.expires_at), statusBadge(item.status),
          <div key="actions" className={styles.actions}>
            {['PENDING', 'EXPIRED'].includes(item.status) && <button type="button" className={ui.textAction} aria-haspopup="dialog"
              onClick={() => setEdit({ type: 'resend', target: item })}>Reenviar</button>}
            {item.status === 'PENDING' && <button type="button" className={ui.textAction} aria-haspopup="dialog"
              onClick={() => setEdit({ type: 'cancel', target: item })}>Cancelar</button>}
          </div>,
        ] }))} />
      <Pager pagination={invitations.result.meta.pagination} onPage={setPage} />
    </>}
    {members.result && <>
      <RanchTable label="Integrantes del equipo" columns={['Integrante', 'Perfil', 'Ranchos asignados', 'Permisos', 'Estado', 'Acciones']}
        rows={members.result.data.map((item) => ({ id: item.id, cells: [
          item.user_id === userId ? 'Tu cuenta' : item.user_id, profiles[item.profile] ?? item.profile,
          assignedRanches(item.ranch_ids), grants(item.permissions), statusBadge(item.status),
          canManage && item.user_id !== userId && item.status === 'ACTIVE' ? <div key="actions" className={styles.actions}>
            {canAssign(item) && <button type="button" className={ui.textAction} aria-haspopup="dialog"
              onClick={() => setEdit({ type: 'assign', target: item })}>Asignar ranchos</button>}
            <button type="button" className={ui.textAction} aria-haspopup="dialog" onClick={() => setEdit({ type: 'revoke', target: item })}>Revocar</button>
          </div> : '—',
        ] }))} />
      <Pager pagination={members.result.meta.pagination} onPage={setPage} />
    </>}
    {edit && canManage && <TeamEdit edit={edit} associationId={associationId} permissions={membership.permissions}
      close={() => setEdit(undefined)} refresh={refresh} saved={() => { setMessage(messages[edit.type]); refresh() }} />}
  </section>
}

type Candidate = { id: string; label: string; pending?: boolean }

function useCandidates(associationId: string, live: boolean, pending: boolean) {
  const [state, setState] = useState<{ key: string; items: Candidate[]; error?: string }>()
  const scope = teamPath(associationId)
  const key = `${scope}:${live}:${pending}`
  useEffect(() => {
    if (!live && !pending) return
    const controller = new AbortController()
    const { signal } = controller
    async function list<T>(path: string) {
      const items: T[] = []
      for (let page = 1; ; page++) {
        signal.throwIfAborted()
        const result = await apiSession.request<T[]>(`${path}&page=${page}`, { signal })
        items.push(...result.data)
        if (!result.meta.pagination?.has_next) return items
      }
    }
    void Promise.allSettled([
      live ? list<RanchData>(`${scope}/ranches/?page_size=100`) : Promise.resolve([]),
      pending ? list<{ ranch_id: string; kind: string; association_id: string }>(`${scope}/affiliation-requests/?page_size=100&status=PENDING`) : Promise.resolve([]),
    ]).then(([directory, requests]) => {
      if (signal.aborted) return
      const candidates = new Map<string, Candidate>()
      if (directory.status === 'fulfilled') for (const ranch of directory.value) {
        if (ranch.affiliation?.association_id === associationId) candidates.set(ranch.id, { id: ranch.id, label: ranch.nombre })
      }
      if (requests.status === 'fulfilled') for (const request of requests.value) {
        if (request.association_id === associationId && request.kind === 'AFFILIATION' && !candidates.has(request.ranch_id)) {
          candidates.set(request.ranch_id, { id: request.ranch_id, label: `${request.ranch_id} · Afiliación pendiente`, pending: true })
        }
      }
      setState({ key, items: [...candidates.values()], error: directory.status === 'rejected' || requests.status === 'rejected'
        ? 'No se pudo consultar todo el directorio de ranchos de la asociación.' : undefined })
    })
    return () => controller.abort()
  }, [associationId, key, live, pending, scope])
  return state?.key === key ? state : { items: [], loading: live || pending }
}

function TeamEdit({ edit, associationId, permissions, close, saved, refresh }: {
  edit: Edit; associationId: string; permissions: string[]; close: () => void; saved: () => void; refresh: () => void
}) {
  const [phone, setPhone] = useState('')
  const [profile, setProfile] = useState<Profile>('EVALUATOR')
  const [profileRevision, setProfileRevision] = useState(0)
  const [reason, setReason] = useState('')
  const [ranches, setRanches] = useState(edit.type === 'assign' ? edit.target.ranch_ids : [])
  const chosenProfile = edit.type === 'assign' ? edit.target.profile : profile
  const choosingRanches = (edit.type === 'invite' || edit.type === 'assign') && chosenProfile !== 'ASSOCIATION_ADMIN'
  const catalog = useResource<ProfileLimit[]>(edit.type === 'invite' ? '/permission-profiles/' : undefined, profileRevision)
  const limits = catalog.result?.data.filter(({ code }) => code === profile).sort((a, b) => b.version.localeCompare(a.version, 'en', { numeric: true }))[0]
  const candidates = useCandidates(associationId, choosingRanches && permissions.includes('affiliation.read_shared'),
    choosingRanches && chosenProfile === 'EVALUATOR' && permissions.includes('affiliation.resolve'))
  const options = new Map(candidates.items.map((item) => [item.id, item]))
  if (edit.type === 'assign') for (const id of edit.target.ranch_ids) {
    if (!options.has(id)) options.set(id, { id, label: id })
  }
  const needsReason = edit.type === 'assign' || edit.type === 'revoke' || edit.type === 'cancel'
  const reference = 'target' in edit ? ('user_id' in edit.target ? edit.target.user_id : edit.target.id) : undefined

  function makeCommand(): TeamCommand {
    const motivo = reason.trim()
    if (needsReason && ([...motivo].length < 10 || [...motivo].length > 1000)) {
      throw new Error('Escribe un motivo de 10 a 1000 caracteres.')
    }
    const base = teamPath(associationId)
    const operation_id = crypto.randomUUID()
    const ranch_ids = ranches.filter((id) => !options.get(id)?.pending || chosenProfile === 'EVALUATOR')
    if (edit.type === 'invite') return { path: `${base}/member-invitations/`, method: 'POST',
      body: { operation_id, telefono: phone.trim(), profile, ranch_ids: choosingRanches ? ranch_ids : [] } }
    const id = encodeURIComponent(edit.target.id)
    const body = { operation_id, base_version: edit.target.version }
    if (edit.type === 'assign') return { path: `${base}/members/${id}/assignments/`, method: 'PATCH',
      body: { ...body, motivo, ranch_ids } }
    if (edit.type === 'revoke') return { path: `${base}/members/${id}/revoke/`, method: 'POST', body: { ...body, motivo } }
    return { path: `${base}/member-invitations/${id}/${edit.type}/`, method: 'POST',
      body: edit.type === 'cancel' ? { ...body, motivo } : body }
  }

  return <TeamOperation title={titles[edit.type]} action={titles[edit.type]} makeCommand={makeCommand} close={close} saved={saved} refresh={refresh}>
    {reference && <p className={styles.reference}>Referencia {reference}</p>}
    {edit.type === 'invite' && <>
      <label>Teléfono con clave internacional<input required type="tel" autoComplete="tel" placeholder="+52…"
        value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
      <label>Perfil<select value={profile} onChange={(event) => { setProfile(event.target.value as Profile); setRanches([]) }}>
        {Object.entries(profiles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <p>La persona deberá aceptar la invitación en OviApp. La concesión depende de los permisos vigentes del administrador.</p>
      <ResourceState {...catalog} retry={() => setProfileRevision((value) => value + 1)} />
      {limits && <details><summary>Límites del perfil (versión {limits.version})</summary>
        {limits.requires_professional_accreditation && <p>Requiere acreditación profesional.</p>}
        <ul>{limits.permissions.map((permission) => <li key={permission}>{permission}</li>)}</ul>
      </details>}
    </>}
    {choosingRanches && <fieldset className={styles.ranchFields}>
      <legend>Ranchos asignados</legend>
      {'loading' in candidates && candidates.loading && <p role="status">Consultando ranchos…</p>}
      {'error' in candidates && candidates.error && <p role="alert">{candidates.error}</p>}
      {[...options.values()].map(({ id, label }) => <label key={id} className={styles.ranchOption}>
        <input type="checkbox" checked={ranches.includes(id)} onChange={() => setRanches((current) =>
          current.includes(id) ? current.filter((item) => item !== id) : [...current, id])} /> {label}</label>)}
      {!options.size && !('loading' in candidates && candidates.loading) && <p>No hay ranchos disponibles para seleccionar.</p>}
    </fieldset>}
    {needsReason && <label>Motivo<textarea required minLength={10} maxLength={1000} rows={3}
      value={reason} onChange={(event) => setReason(event.target.value)} /></label>}
  </TeamOperation>
}
