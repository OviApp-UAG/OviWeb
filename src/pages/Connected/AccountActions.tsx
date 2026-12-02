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

  async function verifyDemoEmail() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await apiSession.request('/auth/demo-email-verification/', { method: 'POST', body: {} })
      await apiSession.reloadUser()
      const current = apiSession.getSnapshot().user
      setVersion(current?.version)
      if (current?.email_verified) setMessage('Correo electrónico verificado.')
      else setError('No se pudo confirmar la verificación del correo.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo verificar el correo.')
    } finally {
      setBusy(false)
    }
  }

  return <div className={`${ui.panel} ${styles.panel}`}><h2>Perfil de tu cuenta</h2><dl className={styles.facts}><div><dt>Correo electrónico</dt><dd>{user.email || 'Sin registrar'}{user.email_verified ? ' · Verificado' : ''}</dd></div><div><dt>Teléfono</dt><dd>{user.telefono || 'Sin registrar'}{user.phone_verified ? ' · Verificado' : ''}</dd></div></dl>
    {user.demo_email_verification_available === true && user.email && !user.email_verified &&
      <button type="button" className={ui.textAction} disabled={busy} onClick={() => void verifyDemoEmail()}>Verificar correo</button>}
    <PortalForm action="Guardar nombre" submitting={busy} onSubmit={() => {
      setBusy(true); setError(''); setMessage('')
      void apiSession.request('/auth/me/', { method: 'PATCH', body: { nombre: nombre.trim(), base_version: version } }).then(() => apiSession.reloadUser()).then(() => { setVersion(apiSession.getSnapshot().user?.version); setMessage('Nombre actualizado.') }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'No se pudo guardar.')).finally(() => setBusy(false))
    }}><label>Nombre<input required minLength={2} maxLength={120} value={nombre} onChange={(event) => setNombre(event.target.value)} /></label></PortalForm>
    {message && <p role="status">{message}</p>}{error && <div role="alert"><p>{error}</p><button type="button" disabled={busy} onClick={() => { setBusy(true); void apiSession.reloadUser().then(() => { const current = apiSession.getSnapshot().user; setVersion(current?.version); setNombre(current?.nombre || ''); setError('') }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'No se pudo actualizar.')).finally(() => setBusy(false)) }}>Cargar perfil actual</button></div>}
    <h3>Mis asociaciones</h3>{institutions.length ? <ul>{institutions.map((membership) => <li key={membership.id}>{membership.scope_name} · {profileName(membership.profile)}</li>)}</ul> : <p>Aún no tienes acceso a una asociación.</p>}
    {user.contact_verification_required !== false && ((!user.phone_verified && user.telefono) || (!user.email_verified && user.email)) &&
      <a href="#acceso/verificacion">Verificar un contacto</a>}
  </div>
}

export function Sessions() {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <div className={`${ui.panel} ${styles.panel}`}>
    <h2>Sesiones</h2>
    <p>Confirma tu identidad para cerrar las sesiones en todos tus dispositivos.</p>
    <PortalForm action="Cerrar todas las sesiones" submitting={busy} onSubmit={() => {
      setBusy(true)
      setError('')
      void apiSession.reauthenticate(password).then(() => apiSession.logout(true)).then(() => {
        window.location.hash = '#acceso'
      }).catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'No se pudo cerrar la sesión.')
      }).finally(() => {
        setPassword('')
        setBusy(false)
      })
    }}>
      <label>Contraseña actual
        <input required type="password" autoComplete="current-password" maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
      </label>
    </PortalForm>
    {error && <p role="alert">{error}</p>}
  </div>
}

type InstitutionalInvitation = Omit<InvitationData, 'ranch_id' | 'telefono'> & {
  association_id: string
  association_name?: string
  ranch_ids: string[]
}
type ReceivedInvitation = InvitationData | InstitutionalInvitation
type AcceptedInvitation = { invitation: InstitutionalInvitation; membership: { user_id: string; profile: string; status: string; permissions: string[] } }

function isInstitutionalInvitation(row: ReceivedInvitation): row is InstitutionalInvitation {
  return typeof row === 'object' && row !== null && !('ranch_id' in row) &&
    'association_id' in row && typeof row.association_id === 'string' && Boolean(row.association_id)
}

function confirmInvitationResponse(
  result: InstitutionalInvitation | AcceptedInvitation,
  requested: InstitutionalInvitation,
  action: 'accept' | 'reject',
  userId: string,
) {
  const accepted = typeof result === 'object' && result !== null && 'invitation' in result ? result : undefined
  const invitation = accepted ? accepted.invitation : result
  const valid = typeof invitation === 'object' && invitation !== null && 'association_id' in invitation && isInstitutionalInvitation(invitation) &&
    invitation.id === requested.id && invitation.association_id === requested.association_id &&
    invitation.status === (action === 'accept' ? 'ACCEPTED' : 'REJECTED')
  const membership = accepted?.membership
  if (!valid || (action === 'accept' && (
    !membership || membership.user_id !== userId || membership.status !== 'ACTIVE' || membership.profile !== requested.profile ||
    !Array.isArray(requested.permissions) || !Array.isArray(membership.permissions) ||
    !membership.permissions.every((permission) => requested.permissions.includes(permission))
  ))) {
    throw new ApiError(502, 'No se pudo confirmar la respuesta. Actualiza las invitaciones para verificar su estado.')
  }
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
  const canVerifyDemoPhone = user?.demo_phone_verification_available === true
  const contactVerificationRequired = user?.contact_verification_required !== false

  async function verifyDemoPhone() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await apiSession.request('/auth/demo-phone-verification/', { method: 'POST', body: {} })
      await apiSession.reloadUser()
      if (!apiSession.getSnapshot().user?.phone_verified) {
        setError('No se pudo confirmar la verificación del teléfono.')
        return
      }
      setPage(1)
      setRevision((value) => value + 1)
      setMessage('Teléfono verificado.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo verificar el teléfono.')
    } finally {
      setBusy(false)
    }
  }

  function scopeLabel(row: InstitutionalInvitation) {
    return row.association_name ||
      user?.memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === row.association_id)?.scope_name ||
      'Nombre de la asociación no disponible'
  }
  function respond(row: InstitutionalInvitation, action: 'accept' | 'reject') {
    if (busy || !user?.phone_verified || row.status !== 'PENDING' || !isInstitutionalInvitation(row)) return
    const previous = pending.current
    if (previous && (previous.id !== row.id || previous.action !== action)) { setError('Primero vuelve a consultar para comprobar el resultado de la operación pendiente.'); return }
    const operation = previous || { id: row.id, action, operation_id: crypto.randomUUID(), base_version: row.version }
    pending.current = operation
    setBusy(true); setError(''); setMessage('')
    void apiSession.request<InstitutionalInvitation | AcceptedInvitation>(`/invitations/${encodeURIComponent(row.id)}/${action}/`, {
      method: 'POST', body: { operation_id: operation.operation_id, base_version: operation.base_version },
    }).then(async ({ data }) => {
      confirmInvitationResponse(data, row, action, user.id)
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
    {user && !user.phone_verified && user.telefono && (
      canVerifyDemoPhone
        ? <p><button type="button" className={ui.textAction} disabled={busy} onClick={() => void verifyDemoPhone()}>Verifica tu teléfono</button> para consultar las invitaciones pendientes que se enviaron a ese número.</p>
        : contactVerificationRequired
          ? <p><a href="#acceso/verificacion">Verifica tu teléfono</a> para consultar las invitaciones pendientes que se enviaron a ese número.</p>
          : <p>Para consultar esas invitaciones se requiere un teléfono verificado. La verificación no está habilitada en este entorno.</p>
    )}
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
          row.status === 'PENDING' && user?.phone_verified ? <div key="actions">
            <button type="button" className={styles.action} disabled={busy} onClick={() => respond(row, 'accept')}>Aceptar</button>{' '}
            <button type="button" className={styles.action} disabled={busy} onClick={() => respond(row, 'reject')}>Rechazar</button>
          </div> : row.status === 'PENDING' ? (
            !canVerifyDemoPhone && contactVerificationRequired
              ? <a key="verify" href="#acceso/verificacion">Verificar teléfono para responder</a>
              : 'Requiere verificación del teléfono'
          ) : 'Sin acciones pendientes',
        ] }))} /> : user?.phone_verified ? <p>No hay invitaciones de asociaciones en esta página.</p> : null}
      <Pager pagination={resource.result.meta.pagination} onPage={setPage} showResultCount={false} />
    </>}
  </section>
}
