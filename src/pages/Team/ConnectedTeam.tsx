import { useEffect, useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { Membership, RanchData } from '../../api/types'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { invitationRecipient, memberName, memberStatus, permissionName, profileName, statusName } from './personLabels'
import { TeamOperation } from './TeamOperation'
import type { TeamCommand } from './TeamOperation'
import styles from './Team.module.css'

const profiles = {
  ASSOCIATION_ADMIN: 'Administrador', EVALUATOR: 'Técnico evaluador', ASSOCIATION_VETERINARIAN: 'Veterinario institucional',
} as const
type Profile = keyof typeof profiles
type Entry = { id: string; version: number; profile: Profile; status: string; permissions: string[]; ranch_ids: string[]; ranch_names?: Record<string, string> }
type Member = Entry & { user_id: string; nombre?: string | null; valid_from: string; valid_until: string | null }
type Invitation = Entry & { association_id: string; expires_at: string; phone_hint?: string }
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

function assignedRanches(item: Entry) {
  if (item.profile === 'ASSOCIATION_ADMIN') return 'Toda la asociación'
  if (!item.ranch_ids.length) return 'Sin ranchos asignados'
  const title = item.ranch_ids.length === 1 ? '1 rancho' : `${item.ranch_ids.length} ranchos`
  const name = (id: string) => item.ranch_names?.[id] || 'Rancho sin nombre disponible'
  if (item.ranch_ids.length === 1) return name(item.ranch_ids[0])
  return <details><summary>{title}</summary><ul>{item.ranch_ids.map((id) => <li key={id}>{name(id)}</li>)}</ul></details>
}

function grants(permissions: string[]) {
  const codes = Array.isArray(permissions) ? [...new Set(permissions.filter((permission) => typeof permission === 'string'))] : []
  return codes.length ? <details className={styles.invitationPermissions}><summary>Ver permisos</summary>
    <ul>{codes.map((permission) => <li key={permission}>{permissionName(permission)}</li>)}</ul></details> : null
}

function statusBadge(status: string) {
  const label = statusName(status)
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
    <header className={`${ui.pageHeader} ${styles.header}`}><div><h1>Equipo y asignaciones</h1><p>Consulta quién tiene acceso y qué ranchos tiene a cargo.</p></div></header>
    {membership?.permissions.includes('vinculo.read') && membership.permissions.includes('vinculo.manage_institutional_members') && <nav className={styles.tabs} aria-label="Secciones de equipo">
      <a href="#equipo" aria-current={!showInvitations ? 'page' : undefined}>Integrantes</a>
      <a href="#equipo/invitaciones" aria-current={showInvitations ? 'page' : undefined}>Invitaciones</a>
    </nav>}
    {associationId && membership ? <AssociationTeam key={`${session.user?.id}:${session.generation}:${associationId}:${showInvitations}`}
      associationId={associationId} showInvitations={showInvitations} membership={membership} userId={session.user?.id} userName={session.user?.nombre} /> :
      <p>{associationId ? 'Tu cuenta no puede administrar el equipo de esta asociación.' : 'Selecciona una asociación para consultar su equipo.'}</p>}
  </main>
}

function AssociationTeam({ associationId, showInvitations, membership, userId, userName }: {
  associationId: string; showInvitations: boolean; membership: Membership; userId?: string; userName?: string
}) {
  const [page, setPage] = useState(1)
  const [memberProfile, setMemberProfile] = useState('')
  const [memberStatusFilter, setMemberStatusFilter] = useState('')
  const [revision, setRevision] = useState(0)
  const [edit, setEdit] = useState<Edit>()
  const [message, setMessage] = useState('')
  const inviteButton = useRef<HTMLButtonElement>(null)
  const canRead = membership.permissions.includes('vinculo.read')
  const canManage = membership.permissions.includes('vinculo.manage_institutional_members')
  const canReadTab = showInvitations ? canManage : canRead
  const path = teamPath(associationId)
  const memberParams = new URLSearchParams({ page: String(page), page_size: '25' })
  if (memberProfile) memberParams.set('profile', memberProfile)
  if (memberStatusFilter) memberParams.set('status', memberStatusFilter)
  const invitations = useResource<Invitation[]>(showInvitations && canReadTab ? `${path}/member-invitations/?page=${page}` : undefined, revision)
  const members = useResource<Member[]>(!showInvitations && canReadTab ? `${path}/members/?${memberParams}` : undefined, revision)
  const showMemberActions = canManage && members.result?.data.some((item) => item.user_id !== userId && item.status === 'ACTIVE')
  const inviting = edit?.type === 'invite'
  const closeEditor = () => {
    if (inviting) inviteButton.current?.focus()
    setEdit(undefined)
  }
  const refresh = () => {
    closeEditor()
    setPage(1)
    setRevision((value) => value + 1)
  }

  return <div className={`${styles.teamLayout}${inviting ? ` ${styles.inviting}` : ''}`}>
    <section className={`${ui.panel} ${styles.directory}`} aria-labelledby="team-directory-heading">
    <div className={styles.directoryHeader}><h2 id="team-directory-heading">{showInvitations ? 'Invitaciones enviadas' : 'Integrantes de la asociación'}</h2>
    {message && <p className={styles.feedback} role="status">{message}</p>}
    {!canReadTab && <p>Tu cuenta no tiene permiso para consultar esta sección.</p>}
    {!showInvitations && canReadTab && <div className={styles.directoryFilters} role="group" aria-label="Filtros de integrantes">
      <label>Perfil<select value={memberProfile} onChange={(event) => { setMemberProfile(event.target.value); setPage(1) }}>
        <option value="">Todos los perfiles</option>
        {Object.entries(profiles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Estado del vínculo<select value={memberStatusFilter} onChange={(event) => { setMemberStatusFilter(event.target.value); setPage(1) }}>
        <option value="">Todos los estados</option>
        <option value="ACTIVE">Sin revocar</option>
        <option value="REVOKED">Revocados</option>
      </select></label>
    </div>}
    <ResourceState {...(showInvitations ? invitations : members)} retry={refresh} />
    </div>
    {invitations.result && <RanchTable label="Invitaciones enviadas por tu cuenta" columns={['Destinatario', 'Perfil institucional', 'Ranchos asignados', 'Vence', 'Estado', 'Acciones']}
        rows={invitations.result.data.filter((item) => item.association_id === associationId).map((item) => ({ id: item.id, cells: [
          invitationRecipient(item.phone_hint), <div key="profile">{profileName(item.profile)}{grants(item.permissions)}</div>,
          assignedRanches(item), formatDate(item.expires_at), statusBadge(item.status),
          <div key="actions" className={styles.actions}>
            {['PENDING', 'EXPIRED'].includes(item.status) && <button type="button" className={ui.textAction} aria-haspopup="dialog" disabled={inviting}
              onClick={() => setEdit({ type: 'resend', target: item })}>Reenviar</button>}
            {item.status === 'PENDING' && <button type="button" className={ui.textAction} aria-haspopup="dialog" disabled={inviting}
              onClick={() => setEdit({ type: 'cancel', target: item })}>Cancelar</button>}
          </div>,
        ] }))} />}
    {members.result && <RanchTable label="Integrantes del equipo" columns={['Nombre', 'Perfil institucional', 'Ranchos asignados', 'Estado del vínculo', ...(showMemberActions ? ['Acciones'] : [])]}
        rows={members.result.data.map((item) => ({ id: item.id, cells: [
          <span key="person" className={styles.person}><strong>{memberName(item.user_id === userId ? userName || item.nombre : item.nombre, item.status === 'REVOKED')}</strong>
            {item.user_id === userId && <small>Tu cuenta</small>}
          </span>,
          <div key="profile">{profileName(item.profile)}{grants(item.permissions)}</div>,
          assignedRanches(item), statusBadge(memberStatus(item)),
          ...(showMemberActions ? [item.user_id !== userId && item.status === 'ACTIVE' ? <div key="actions" className={styles.actions}>
            {canAssign(item) && <button type="button" className={ui.textAction} aria-haspopup="dialog" disabled={inviting}
              onClick={() => setEdit({ type: 'assign', target: item })}>Asignar ranchos</button>}
            <button type="button" className={ui.textAction} aria-haspopup="dialog" disabled={inviting} onClick={() => setEdit({ type: 'revoke', target: item })}>Revocar</button>
          </div> : '—'] : []),
        ] }))} />}
    <div className={styles.directoryFooter}>
      {canManage && <button ref={inviteButton} className={styles.invite} type="button" aria-expanded={inviting} aria-disabled={inviting}
        aria-controls={inviting ? 'team-invitation' : undefined} onClick={() => {
          if (!inviting) { setMessage(''); setEdit({ type: 'invite' }) }
        }}>Invitar integrante</button>}
      <Pager pagination={(showInvitations ? invitations : members).result?.meta.pagination} onPage={setPage} />
    </div>
    </section>
    {edit && canManage && <TeamEdit key={'target' in edit ? `${edit.type}:${edit.target.id}` : edit.type}
      edit={edit} associationId={associationId} permissions={membership.permissions}
      close={closeEditor} refresh={refresh} saved={() => { setMessage(messages[edit.type]); refresh() }} />}
  </div>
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
      pending ? list<{ ranch_id: string; ranch_name?: string; kind: string; association_id: string }>(`${scope}/affiliation-requests/?page_size=100&status=PENDING`) : Promise.resolve([]),
    ]).then(([directory, requests]) => {
      if (signal.aborted) return
      const candidates = new Map<string, Candidate>()
      if (directory.status === 'fulfilled') for (const ranch of directory.value) {
        if (ranch.affiliation?.association_id === associationId) candidates.set(ranch.id, { id: ranch.id, label: ranch.nombre })
      }
      if (requests.status === 'fulfilled') for (const request of requests.value) {
        if (request.association_id === associationId && request.kind === 'AFFILIATION' && request.ranch_name && !candidates.has(request.ranch_id)) {
          candidates.set(request.ranch_id, { id: request.ranch_id, label: `${request.ranch_name} · Afiliación pendiente`, pending: true })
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
  const possibleGrants = limits?.permissions.filter((permission) => permissions.includes(permission)) ?? []
  const candidates = useCandidates(associationId, choosingRanches && permissions.includes('affiliation.read_shared'),
    choosingRanches && chosenProfile === 'EVALUATOR' && permissions.includes('affiliation.resolve'))
  const options = new Map(candidates.items.map((item) => [item.id, item]))
  if (edit.type === 'assign') for (const id of edit.target.ranch_ids) {
    if (!options.has(id)) options.set(id, { id, label: edit.target.ranch_names?.[id] || 'Rancho asignado sin nombre disponible' })
  }
  const needsReason = edit.type === 'assign' || edit.type === 'revoke' || edit.type === 'cancel'
  const person = 'target' in edit
    ? ('user_id' in edit.target ? memberName(edit.target.nombre) : invitationRecipient(edit.target.phone_hint))
    : undefined

  function makeCommand(): TeamCommand {
    const motivo = reason.trim()
    if (needsReason && ([...motivo].length < 10 || [...motivo].length > 1000)) {
      throw new Error('Escribe un motivo de 10 a 1000 caracteres.')
    }
    const base = teamPath(associationId)
    const operation_id = crypto.randomUUID()
    const ranch_ids = ranches.filter((id) => !options.get(id)?.pending || chosenProfile === 'EVALUATOR')
    if (edit.type === 'invite') {
      if (!limits) throw new Error('Consulta el perfil antes de enviar la invitación.')
      return { path: `${base}/member-invitations/`, method: 'POST',
        body: { operation_id, telefono: phone.trim(), profile, ranch_ids: choosingRanches ? ranch_ids : [] } }
    }
    const id = encodeURIComponent(edit.target.id)
    const body = { operation_id, base_version: edit.target.version }
    if (edit.type === 'assign') return { path: `${base}/members/${id}/assignments/`, method: 'PATCH',
      body: { ...body, motivo, ranch_ids } }
    if (edit.type === 'revoke') return { path: `${base}/members/${id}/revoke/`, method: 'POST', body: { ...body, motivo } }
    return { path: `${base}/member-invitations/${id}/${edit.type}/`, method: 'POST',
      body: edit.type === 'cancel' ? { ...body, motivo } : body }
  }

  return <TeamOperation title={titles[edit.type]} action={edit.type === 'invite' ? 'Guardar invitación' : titles[edit.type]}
    inline={edit.type === 'invite'} makeCommand={makeCommand} close={close} saved={saved} refresh={refresh}>
    {person && <p><strong>{person}</strong>{'target' in edit && <> · {profileName(edit.target.profile)}</>}</p>}
    {edit.type === 'invite' && <>
      <label>Perfil<select value={profile} onChange={(event) => { setProfile(event.target.value as Profile); setRanches([]) }}>
        {Object.entries(profiles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Teléfono con clave internacional<input required type="tel" autoComplete="tel" placeholder="+52…"
        value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
      <p>La invitación aparecerá en OviApp cuando la persona verifique ese teléfono en su cuenta.</p>
      <ResourceState {...catalog} retry={() => setProfileRevision((value) => value + 1)} />
      {limits && <details><summary>Permisos que podrían concederse</summary>
        <p>La API confirma los permisos efectivos con el perfil y el vínculo vigente al emitir la invitación.</p>
        {limits.requires_professional_accreditation && <p>Requiere acreditación profesional.</p>}
        {possibleGrants.length > 0 ? <ul>{possibleGrants.map((permission) => <li key={permission}>{permissionName(permission)}</li>)}</ul> :
          <p>No hay permisos de ese perfil que aparezcan en tu vínculo actual.</p>}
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
