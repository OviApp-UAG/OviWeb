import { useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { useSession } from '../../api/useSession'
import { useResource } from '../../api/useResource'
import type { InvitationData } from '../../api/types'
import { ApiError } from '../../api/session'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import { permissionName, profileName, statusName } from '../Team/personLabels'
import { Pager, ResourceState } from './ResourceState'
import ui from '../../components/ui/ui.module.css'
import styles from './Connected.module.css'

export function Profile() {
  const { user } = useSession()
  const [nombre, setNombre] = useState(user?.nombre || '')
  const [version, setVersion] = useState(user?.version)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  if (!user) return null
  const institutions = user.memberships.filter(({ scope_type }) => scope_type === 'ASSOCIATION')
  return <div className={`${ui.panel} ${styles.panel}`}><h2>Perfil de tu cuenta</h2><dl className={styles.facts}><div><dt>Correo electrónico</dt><dd>{user.email || 'Sin registrar'}{user.email_verified ? ' · Verificado' : ''}</dd></div><div><dt>Teléfono</dt><dd>{user.telefono || 'Sin registrar'}{user.phone_verified ? ' · Verificado' : ''}</dd></div></dl>
    <PortalForm action="Guardar nombre" submitting={busy} onSubmit={() => {
      setBusy(true); setError(''); setMessage('')
      void apiSession.request('/auth/me/', { method: 'PATCH', body: { nombre: nombre.trim(), base_version: version } }).then(() => apiSession.reloadUser()).then(() => { setVersion(apiSession.getSnapshot().user?.version); setMessage('Nombre actualizado.') }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'No se pudo guardar.')).finally(() => setBusy(false))
    }}><label>Nombre<input required minLength={2} maxLength={120} value={nombre} onChange={(event) => setNombre(event.target.value)} /></label></PortalForm>
    {message && <p role="status">{message}</p>}{error && <div role="alert"><p>{error}</p><button type="button" disabled={busy} onClick={() => { setBusy(true); void apiSession.reloadUser().then(() => { const current = apiSession.getSnapshot().user; setVersion(current?.version); setNombre(current?.nombre || ''); setError('') }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'No se pudo actualizar.')).finally(() => setBusy(false)) }}>Cargar perfil actual</button></div>}
    <h3>Mis asociaciones</h3>{institutions.length ? <ul>{institutions.map((membership) => <li key={membership.id}>{membership.scope_name} · {profileName(membership.profile)}</li>)}</ul> : <p>Aún no tienes acceso a una asociación.</p>}
    {user.contact_verification_required !== false && <a href="#acceso/verificacion">Verificar un contacto</a>}
  </div>
}

export function Sessions() {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <div className={`${ui.panel} ${styles.panel}`}><h2>Sesiones</h2><p>Confirma tu contraseña para cerrar las sesiones en todos tus dispositivos.</p><PortalForm action="Cerrar todas las sesiones" submitting={busy} onSubmit={() => { setBusy(true); setError(''); void apiSession.reauthenticate(password).then(() => apiSession.logout(true)).then(() => { window.location.hash = '#acceso' }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'No se pudo cerrar la sesión.')).finally(() => { setPassword(''); setBusy(false) }) }}><label>Contraseña actual<input required type="password" autoComplete="current-password" maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} /></label></PortalForm>{error && <p role="alert">{error}</p>}</div>
}

type InstitutionalInvitation = Omit<InvitationData, 'ranch_id'> & { association_id: string; association_name?: string }
type ReceivedInvitation = InvitationData | InstitutionalInvitation

function isInstitutionalInvitation(row: ReceivedInvitation): row is InstitutionalInvitation {
  return 'association_id' in row && typeof row.association_id === 'string' && Boolean(row.association_id)
}

export function Invitations() {
  const { user, generation, phase } = useSession()
  if (phase !== 'authenticated' || !user) return null
  return <InvitationInbox key={`${user.id}:${generation}`} />
}

function InvitationInbox() {
  const { user } = useSession()
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const pending = useRef<{ id: string; action: string; operation_id: string; base_version: number } | null>(null)
  const resource = useResource<ReceivedInvitation[]>(`/invitations/?page=${page}&page_size=25`, revision)
  const invitations = resource.result?.data.filter(isInstitutionalInvitation)
  function scopeLabel(row: InstitutionalInvitation) {
    return row.association_name ||
      user?.memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === row.association_id)?.scope_name ||
      'Nombre de la asociación no disponible'
  }
  function respond(row: InstitutionalInvitation, action: 'accept' | 'reject') {
    if (busy || !isInstitutionalInvitation(row)) return
    const previous = pending.current
    if (previous && (previous.id !== row.id || previous.action !== action)) { setError('Primero vuelve a consultar para comprobar el resultado de la operación pendiente.'); return }
    const operation = previous || { id: row.id, action, operation_id: crypto.randomUUID(), base_version: row.version }
    pending.current = operation
    setBusy(true); setError(''); setMessage('')
    void apiSession.request(`/invitations/${row.id}/${action}/`, { method: 'POST', body: { operation_id: operation.operation_id, base_version: operation.base_version } }).then(async () => {
      pending.current = null
      setRevision((value) => value + 1)
      setMessage(action === 'accept' ? 'Invitación aceptada.' : 'Invitación rechazada.')
      if (action === 'accept') {
        try { await apiSession.reloadUser() } catch { setError('La invitación se aceptó. Usa Actualizar invitaciones para cargar el acceso a la asociación.') }
      }
    }).catch((cause: unknown) => { if (cause instanceof ApiError && cause.status !== 0 && cause.status < 500) pending.current = null; setError(cause instanceof Error ? cause.message : 'No se pudo responder.') }).finally(() => setBusy(false))
  }
  return <section>
    <h2>Invitaciones de asociaciones</h2>
    <p>Consulta la asociación y los permisos propuestos antes de aceptar.</p>
    <ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message} {user?.memberships.some(({ scope_type }) => scope_type === 'ASSOCIATION') && <a href="#resumen">Ir al resumen</a>}</p>}
    <button type="button" className={styles.action} disabled={busy}
      onClick={() => {
        setBusy(true); pending.current = null; setError(''); setRevision((value) => value + 1)
        void apiSession.reloadUser().catch(() => setError('No se pudo actualizar el acceso de tu cuenta.')).finally(() => setBusy(false))
      }}>Actualizar invitaciones</button>
    {resource.result && invitations && <>
      {invitations.length ? <RanchTable label="Invitaciones de asociaciones" columns={['Asociación', 'Acceso', 'Vence', 'Estado', 'Respuesta']}
        rows={invitations.map((row) => ({ id: row.id, cells: [
          scopeLabel(row),
          <div key="profile"><span>{profileName(row.profile)}</span>
            {Array.isArray(row.permissions) && row.permissions.length > 0 && <details><summary>Ver permisos</summary>
              <ul>{row.permissions.map((permission) => <li key={permission}>{permissionName(permission)}</li>)}</ul></details>}
          </div>,
          <time key="expiry" dateTime={row.expires_at}>{new Date(row.expires_at).toLocaleString('es-MX')}</time>,
          statusName(row.status),
          row.status === 'PENDING' ? <div key="actions">
            <button type="button" className={styles.action} disabled={busy} onClick={() => respond(row, 'accept')}>Aceptar</button>{' '}
            <button type="button" className={styles.action} disabled={busy} onClick={() => respond(row, 'reject')}>Rechazar</button>
          </div> : 'Sin acciones pendientes',
        ] }))} /> : <p>No hay invitaciones de asociaciones en esta página.</p>}
      <Pager pagination={resource.result.meta.pagination} onPage={setPage} showResultCount={false} />
    </>}
  </section>
}
