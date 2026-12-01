import { useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { ApiResult, Membership } from '../../api/types'
import { canViewOwnAffiliations, hasGrant } from '../../app/workspace'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from './ResourceState'
import { invitationRecipient, memberName, memberStatus, permissionName, profileName, statusName } from '../Team/personLabels'
import { canRevoke, grantCeiling, grantCodes, invitePermissions, ownerRanches } from './ownRanchData'
import type { InviteProfile, OwnRanch, RanchInvitation, RanchMember, RanchProfile } from './ownRanchData'
import styles from './Connected.module.css'

type Command = { path: string; method: 'POST' | 'PATCH'; values: Record<string, unknown> }

function RanchCommand<T>({ action, prepare, beforeSend, onSaved, onRefresh, children }: {
  action: string; prepare: (values: FormData) => Command; beforeSend?: (values: FormData) => Promise<void>;
  onSaved: (result: ApiResult<T>) => void; onRefresh?: () => void; children?: ReactNode;
}) {
  const [state, setState] = useState<'ready' | 'sending' | 'retry' | 'refresh'>('ready')
  const [error, setError] = useState('')
  const pending = useRef(false)
  const command = useRef<Command>(undefined)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current || state === 'refresh') return
    const form = event.currentTarget
    const values = new FormData(form)
    pending.current = true
    setState('sending'); setError('')
    try {
      if (!command.current) {
        const prepared = prepare(values)
        await beforeSend?.(values)
        command.current = prepared
      }
      const { path, method, values: body } = command.current
      const result = await apiSession.request<T>(path, { method, body })
      command.current = undefined
      onSaved(result)
      setState('ready')
    } catch (cause) {
      const uncertain = Boolean(command.current && cause instanceof ApiError && (cause.status === 0 || cause.status >= 500))
      if (!uncertain) command.current = undefined
      setState(uncertain ? 'retry' : onRefresh && cause instanceof ApiError && [403, 404, 409].includes(cause.status) ? 'refresh' : 'ready')
      setError(cause instanceof Error ? cause.message : 'No se pudo completar la operación.')
    } finally { pending.current = false }
  }

  return <form onSubmit={(event) => void submit(event)}>
    {children && <fieldset className={styles.fields} disabled={state !== 'ready'}>{children}</fieldset>}
    {error && <p className={styles.error} role="alert">{error}</p>}
    {state === 'refresh' ? <button type="button" className={styles.action} onClick={onRefresh}>Actualizar datos</button> :
      <button type="submit" className={styles.action} disabled={state === 'sending'}>
        {state === 'sending' ? 'Guardando…' : state === 'retry' ? 'Reintentar la misma operación' : action}
      </button>}
  </form>
}

export function OwnRanchWorkspace({ startRegistration = false }: { startRegistration?: boolean }) {
  const session = useSession()
  if (session.phase !== 'authenticated' || !session.user) return null
  return <main id="ranchos-propios" className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Mis ranchos</h1><p>Consulta los datos de cada rancho y administra quién puede trabajar en él.</p></div></header>
    <nav className={ui.sectionNav} aria-label="Ranchos propios">
      <a href="#ranchos-propios" aria-current="page">Gestión del rancho</a>
      {ownerRanches(session.user.memberships).some(canViewOwnAffiliations) && <a href="#afiliaciones/propias">Mis afiliaciones</a>}
      {session.user.memberships.some((membership) => membership.scope_type === 'RANCH' && hasGrant(membership, 'animal.read')) &&
        <a href="#datos/inventario">Inventario</a>}
      <a href="#cuenta/invitaciones">Invitaciones recibidas</a>
    </nav>
    <OwnedRanches key={session.user.id} userId={session.user.id} memberships={session.user.memberships} startRegistration={startRegistration} />
  </main>
}

function OwnedRanches({ userId, memberships, startRegistration }: { userId: string; memberships: Membership[]; startRegistration: boolean }) {
  const owners = ownerRanches(memberships)
  const [selected, setSelected] = useState('')
  const [creating, setCreating] = useState(startRegistration)
  const [message, setMessage] = useState('')
  const [reloadError, setReloadError] = useState('')
  const membership = owners.find((owner) => owner.scope_id === selected) ?? (owners.length === 1 ? owners[0] : undefined)
  const reloadUser = async () => {
    setReloadError('')
    try { await apiSession.reloadUser() } catch { setReloadError('El rancho quedó registrado. Actualiza tus vínculos para abrirlo.') }
  }
  return <>
    <div className={styles.fields}>
      {owners.length > 0 && <label>Rancho<select value={membership?.scope_id ?? ''} onChange={(event) => {
        setSelected(event.currentTarget.value); setCreating(false); setMessage('')
      }}>{owners.length !== 1 && <option value="">Selecciona un rancho</option>}
        {owners.map((owner) => <option key={owner.scope_id} value={owner.scope_id}>{owner.scope_name}</option>)}
      </select></label>}
      <button type="button" aria-expanded={creating} onClick={() => { setCreating((open) => !open); setMessage('') }}>
        {creating ? 'Cerrar registro' : 'Registrar un rancho'}
      </button>
    </div>
    {message && <p role="status">{message}</p>}
    {reloadError && <div role="alert"><p>{reloadError}</p><button type="button" className={ui.textAction}
      onClick={() => void reloadUser()}>Actualizar vínculos</button></div>}
    {!creating && !owners.length && <p>Los ranchos que registres aparecerán aquí.</p>}
    {creating ? <section className={`${ui.panel} ${styles.panel}`}>
      <h2>Datos del rancho</h2>
      <RanchCommand<OwnRanch> action="Registrar rancho" prepare={(values) => ({ path: '/ranches/', method: 'POST', values: ranchPayload(values) })}
        onSaved={(result) => {
          setSelected(result.data.id); setCreating(false)
          const warnings = (result.meta as { warnings?: { message: string }[] }).warnings
          setMessage(['Rancho registrado.', ...(warnings?.map(({ message }) => message) ?? [])].join(' '))
          void reloadUser()
        }}><RanchFields /></RanchCommand>
    </section> : membership && <RanchManagement key={membership.scope_id} membership={membership} userId={userId} />}
  </>
}

const ranchTexts = [
  { name: 'nombre', label: 'Nombre', length: 120, minimum: 2 },
  { name: 'pais', label: 'País (código ISO de dos letras)', length: 2, minimum: 2 },
  { name: 'estado', label: 'Estado', length: 120, minimum: 1 },
  { name: 'municipio', label: 'Municipio', length: 120, minimum: 1 },
  { name: 'localidad', label: 'Localidad', length: 120, minimum: 1 },
  { name: 'ubicacion_descriptiva', label: 'Ubicación descriptiva', length: 1000, minimum: 1 },
  { name: 'timezone', label: 'Zona horaria IANA', length: 64, minimum: 1 },
] as const

function RanchFields({ ranch }: { ranch?: OwnRanch }) {
  return <>
    {ranchTexts.map(({ name, label, length, minimum }) => <label key={name}>{label}<input name={name}
      required minLength={minimum} maxLength={length} defaultValue={ranch?.[name] ?? (name === 'pais' ? 'MX' : name === 'timezone' ? 'America/Mexico_City' : '')} /></label>)}
    <label>UPP<input name="upp" maxLength={64} defaultValue={ranch?.upp ?? ''} /></label>
    <label>Dirección privada<input name="direccion" maxLength={500} defaultValue={ranch?.direccion ?? ''} /></label>
    <label>Latitud<input name="latitude" type="number" min={-90} max={90} step={0.000001} defaultValue={ranch?.latitude ?? ''} /></label>
    <label>Longitud<input name="longitude" type="number" min={-180} max={180} step={0.000001} defaultValue={ranch?.longitude ?? ''} /></label>
    {ranch && <label>Motivo si cambia la zona horaria<input name="motivo" minLength={10} maxLength={1000} /></label>}
  </>
}

function ranchPayload(form: FormData, ranch?: OwnRanch) {
  function read(key: string) { return String(form.get(key) ?? '').trim() }
  const payload: Record<string, unknown> = { operation_id: crypto.randomUUID() }
  const text = Object.fromEntries(ranchTexts.map(({ name }) => [name, name === 'pais' ? read(name).toUpperCase() : read(name)]))
  const inputs = { ...text, upp: read('upp') || null, direccion: read('direccion') || null }
  for (const [key, value] of Object.entries(inputs)) {
    if (!ranch || value !== (ranch[key as keyof OwnRanch] ?? null)) payload[key] = value
  }
  const lat = read('latitude') ? Number(read('latitude')) : null
  const lon = read('longitude') ? Number(read('longitude')) : null
  if ((lat === null) !== (lon === null)) throw new Error('Indica ambas coordenadas o deja los dos campos vacíos.')
  if (!ranch || lat !== (ranch.latitude ?? null) || lon !== (ranch.longitude ?? null)) {
    payload.latitude = lat; payload.longitude = lon
  }
  if (ranch) {
    if (Object.keys(payload).length === 1) throw new Error('Cambia al menos un dato del rancho.')
    const reason = read('motivo')
    if (payload.timezone && [...reason].length < 10) throw new Error('Indica el motivo del cambio de zona horaria con al menos 10 caracteres.')
    payload.base_version = ranch.version
    if (reason) payload.motivo = reason
  }
  return payload
}

const dateFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
function dateTime(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : <time dateTime={value}>{dateFormat.format(date)}</time>
}

function RanchManagement({ membership, userId }: { membership: Membership; userId: string }) {
  const [view, setView] = useState<'details' | 'members' | 'invitations'>('details')
  const [revision, setRevision] = useState(0)
  const [editing, setEditing] = useState(false)
  const [message, setMessage] = useState('')
  const path = `/ranches/${encodeURIComponent(membership.scope_id)}/`
  const grants = grantCodes(membership)
  const canInvite = (Object.keys(invitePermissions) as InviteProfile[]).some((profile) => grants.has(invitePermissions[profile]))
  const resource = useResource<OwnRanch>(grants.has('ranch.read') ? path : undefined, revision)
  const ranch = resource.result?.data.id === membership.scope_id ? resource.result.data : undefined
  const refresh = () => { setEditing(false); setRevision((value) => value + 1) }
  return <section className={`${ui.panel} ${styles.panel}`} aria-label={`Administración de ${membership.scope_name}`}>
    <h2>{ranch?.nombre ?? membership.scope_name}</h2>
    <div className={styles.pager} role="group" aria-label="Administración del rancho">
      <button type="button" aria-pressed={view === 'details'} onClick={() => setView('details')}>Ficha</button>
      {grants.has('vinculo.read') && <button type="button" aria-pressed={view === 'members'} onClick={() => setView('members')}>Integrantes</button>}
      {canInvite && <button type="button" aria-pressed={view === 'invitations'} onClick={() => setView('invitations')}>Invitaciones</button>}
    </div>
    <ResourceState {...resource} retry={refresh} />
    {view === 'details' && <>
      {!grants.has('ranch.read') && <p>Tu vínculo no permite consultar la ficha del rancho.</p>}
      {message && <p role="status">{message}</p>}
      {ranch && !editing && <>
        <dl className={styles.facts}><div><dt>País y ubicación</dt><dd>{[ranch.localidad, ranch.municipio, ranch.estado, ranch.pais].join(', ')}</dd></div>
          <div><dt>Ubicación descriptiva</dt><dd>{ranch.ubicacion_descriptiva}</dd></div>
          <div><dt>Zona horaria</dt><dd>{ranch.timezone}</dd></div><div><dt>UPP</dt><dd>{ranch.upp ?? '—'}</dd></div>
          {Object.hasOwn(ranch, 'direccion') && <div><dt>Dirección privada</dt><dd>{ranch.direccion ?? '—'}</dd></div>}
          {ranch.latitude != null && ranch.longitude != null && <div><dt>Coordenadas</dt><dd>{ranch.latitude}, {ranch.longitude}</dd></div>}
        </dl>
        {grants.has('ranch.manage') && ranch.official_owner_id && <button className={styles.action} type="button" onClick={() => { setEditing(true); setMessage('') }}>Editar rancho</button>}
      </>}
      {ranch && editing && grants.has('ranch.manage') && ranch.official_owner_id && <>
        <RanchCommand key={ranch.version} action="Guardar rancho" prepare={(form) => ({ path, method: 'PATCH', values: ranchPayload(form, ranch) })}
          onRefresh={refresh} onSaved={() => { setMessage('Datos actualizados.'); refresh() }}><RanchFields ranch={ranch} /></RanchCommand>
        <button type="button" className={ui.textAction} onClick={() => setEditing(false)}>Volver a la ficha</button>
      </>}
    </>}
    {view === 'members' && grants.has('vinculo.read') && <Members path={path} userId={userId}
      officialOwner={ranch?.official_owner_id ?? (membership.principal ? userId : undefined)} grants={grants} />}
    {view === 'invitations' && canInvite && <Invitations path={path} ranchId={membership.scope_id} grants={grants} />}
  </section>
}

function Permissions({ items }: { items: string[] }) {
  return Array.isArray(items) && items.length > 0 ? <details><summary>Ver permisos</summary>
    <ul>{items.map((permission) => <li key={permission}>{permissionName(permission)}</li>)}</ul></details> : null
}

function Members({ path, userId, officialOwner, grants }: { path: string; userId: string; officialOwner?: string; grants: ReadonlySet<string> }) {
  const { user } = useSession()
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState<RanchMember>()
  const [message, setMessage] = useState('')
  const data = useResource<RanchMember[]>(`${path}members/?page=${page}`, revision)
  const refresh = () => { setSelected(undefined); setPage(1); setRevision((value) => value + 1) }
  return <>
    <h3>Integrantes del rancho</h3>
    {message && <p role="status">{message}</p>}
    <ResourceState {...data} retry={refresh} />
    {data.result && <><RanchTable label="Integrantes" columns={['Integrante', 'Acceso', 'Estado', 'Acciones']}
      rows={data.result.data.map((item) => ({ id: item.id, cells: [
        <span key="person"><strong>{memberName(item.user_id === userId ? user?.nombre || item.nombre : item.nombre, item.status === 'REVOKED')}</strong>
          {item.user_id === userId && <small> · Tu cuenta</small>}</span>,
        <div key="profile">{profileName(item.profile)}<Permissions items={item.permissions} /></div>,
        <div key="status">{statusName(memberStatus(item))}{memberStatus(item) === 'ACTIVE' && item.valid_until && <div>Hasta {dateTime(item.valid_until)}</div>}</div>,
        canRevoke(item, officialOwner, userId, grants) ? <button type="button" className={ui.textAction} key="action" onClick={() => {
          setMessage(''); setSelected(item)
        }}>Revocar acceso</button> : '—'] }))} />
      <Pager pagination={data.result.meta.pagination} onPage={(next) => { setSelected(undefined); setPage(next) }} /></>}
    {selected && canRevoke(selected, officialOwner, userId, grants) && <section className={styles.panel} aria-label="Confirmar revocación">
      <h4>Revocar acceso</h4><p><strong>{memberName(selected.nombre)}</strong> · {profileName(selected.profile)}</p>
      <RanchCommand key={`${selected.id}:${selected.version}`} action="Confirmar revocación" prepare={(form) => ({
        path: `${path}members/${encodeURIComponent(selected.id)}/revoke/`, method: 'POST', values: versionedReason(form, selected.version),
      })} beforeSend={selected.profile === 'OWNER' ? async (form) => {
        await apiSession.reauthenticate(String(form.get('password') ?? ''))
      } : undefined} onRefresh={refresh} onSaved={() => { setMessage('Acceso revocado.'); refresh() }}>
        <label>Motivo<input name="motivo" required minLength={10} maxLength={1000} /></label>
        {selected.profile === 'OWNER' && <label>Confirma tu contraseña<input name="password" type="password" required maxLength={128}
          autoComplete="current-password" /></label>}
      </RanchCommand>
      <button type="button" className={ui.textAction} onClick={() => setSelected(undefined)}>Cerrar revocación</button>
    </section>}
  </>
}

function versionedReason(form: FormData, version: number) {
  const reason = String(form.get('motivo') ?? '').trim()
  if ([...reason].length < 10) throw new Error('El motivo debe tener al menos 10 caracteres.')
  return { operation_id: crypto.randomUUID(), base_version: version, motivo: reason }
}

function Invitations({ path, ranchId, grants }: { path: string; ranchId: string; grants: ReadonlySet<string> }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [editing, setEditing] = useState<{ action: 'cancel' | 'resend'; invitation: RanchInvitation }>()
  const [creating, setCreating] = useState(false)
  const [message, setMessage] = useState('')
  const data = useResource<RanchInvitation[]>(`${path}invitations/?page=${page}`, revision)
  const refresh = () => { setEditing(undefined); setCreating(false); setPage(1); setRevision((value) => value + 1) }
  const saved = (text: string) => { setMessage(text); refresh() }
  return <>
    <h3>Invitaciones del rancho</h3>
    <button type="button" className={styles.action} onClick={() => { setEditing(undefined); setCreating((open) => !open); setMessage('') }}>
      {creating ? 'Cerrar invitación' : 'Invitar integrante'}</button>
    {creating && <InviteForm path={path} grants={grants} onSave={() => saved('Invitación interna creada.')} />}
    {message && <p role="status">{message}</p>}
    <ResourceState {...data} retry={refresh} />
    {data.result && <><RanchTable label="Invitaciones enviadas" columns={['Destinatario', 'Acceso', 'Estado', 'Vence', 'Acciones']}
      rows={data.result.data.filter((item) => item.ranch_id === ranchId).map((item) => ({ id: item.id, cells: [
        invitationRecipient(item.phone_hint, item.telefono),
        <div key="profile">{profileName(item.profile)}<Permissions items={item.permissions} /></div>,
        statusName(item.status), dateTime(item.expires_at),
        <span key="actions">
          {(item.status === 'PENDING' || item.status === 'EXPIRED') && <button type="button" className={ui.textAction} onClick={() => {
            setCreating(false); setMessage(''); setEditing({ action: 'resend', invitation: item })
          }}>Reenviar</button>}
          {item.status === 'PENDING' && item.telefono && <button type="button" className={ui.textAction} onClick={() => {
            setCreating(false); setMessage(''); setEditing({ action: 'cancel', invitation: item })
          }}>Cancelar</button>}
        </span>] }))} />
      <Pager pagination={data.result.meta.pagination} onPage={(next) => { setEditing(undefined); setPage(next) }} /></>}
    {editing && <section className={styles.panel}>
      <h4>{editing.action === 'cancel' ? 'Cancelar invitación' : 'Reenviar invitación interna'}</h4>
      <p>{invitationRecipient(editing.invitation.phone_hint, editing.invitation.telefono)} · {profileName(editing.invitation.profile)}</p>
      <RanchCommand key={`${editing.invitation.id}:${editing.invitation.version}:${editing.action}`}
        action={editing.action === 'cancel' ? 'Confirmar cancelación' : 'Confirmar reenvío'} prepare={(form) => ({
          path: `${path}invitations/${encodeURIComponent(editing.invitation.id)}/${editing.action}/`, method: 'POST',
          values: editing.action === 'cancel' ? versionedReason(form, editing.invitation.version) :
            { operation_id: crypto.randomUUID(), base_version: editing.invitation.version },
        })} onRefresh={refresh} onSaved={() => saved(editing.action === 'cancel' ? 'Invitación cancelada.' : 'Invitación interna reenviada.')}>
        {editing.action === 'cancel' && <label>Motivo<input name="motivo" required minLength={10} maxLength={1000} /></label>}
      </RanchCommand>
      <button type="button" className={ui.textAction} onClick={() => setEditing(undefined)}>Cerrar</button>
    </section>}
  </>
}

function InviteForm({ path, grants, onSave }: { path: string; grants: ReadonlySet<string>; onSave: () => void }) {
  const [revision, setRevision] = useState(0)
  const catalog = useResource<RanchProfile[]>('/permission-profiles/', revision)
  const choices = (Object.keys(invitePermissions) as InviteProfile[]).filter((code) => grants.has(invitePermissions[code]))
  const [selected, setSelected] = useState(choices[0])
  const profile = catalog.result?.data.find((item) => item.code === selected && item.version === (selected === 'WORKER' ? '1.1' : '1.0'))
  const options = grantCeiling(profile, grants)
  return <section className={styles.panel}>
    <h4>Invitar a trabajar en el rancho</h4>
    <ResourceState {...catalog} retry={() => setRevision((value) => value + 1)} />
    {catalog.result && !profile && <p>El perfil seleccionado no figura en el catálogo vigente.</p>}
    {catalog.result && <>
      <div className={styles.fields}><label>Perfil<select value={selected} onChange={(event) => setSelected(event.currentTarget.value as InviteProfile)}>
        {choices.map((code) => <option key={code} value={code}>{profileName(code)}</option>)}
      </select></label></div>
      {profile && <RanchCommand key={selected} action="Crear invitación" prepare={(form) => ({ path: `${path}invitations/`, method: 'POST',
        values: { operation_id: crypto.randomUUID(), profile: selected, telefono: String(form.get('telefono') ?? '').trim(),
          permissions: form.getAll('permissions').filter((code) => options.includes(String(code))) },
      })} onSaved={onSave}>
        <label>Teléfono en formato internacional<input name="telefono" type="tel" required maxLength={16} pattern="\+[1-9][0-9]{7,14}" placeholder="+52…" /></label>
        <div><strong>Permisos a conceder</strong>{options.map((permission) => <label key={permission}>
          <input type="checkbox" name="permissions" value={permission} /> {permissionName(permission)}</label>)}</div>
        {profile.requires_professional_accreditation && <p>La aceptación requiere acreditación profesional.</p>}
      </RanchCommand>}
    </>}
  </section>
}
