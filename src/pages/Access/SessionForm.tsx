import { useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import { useSession } from '../../api/useSession'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import styles from './Access.module.css'

export function SessionForm({ reauthenticate = false }: { reauthenticate?: boolean }) {
  const session = useSession()
  const [identifier, setIdentifier] = useState(session.user?.email || '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <>
    {session.notice && <p role="status" className={styles.registrationHint}>{session.notice}</p>}
    {reauthenticate && <p className={styles.registrationHint}>Confirma tu identidad para continuar. Los formularios de esta pestaña se conservan mientras la sesión está bloqueada.</p>}
    {error && <p role="alert" className={styles.registrationError}>{error}</p>}
    <PortalForm action={reauthenticate ? 'Confirmar sesión' : 'Entrar'} submitting={busy} onSubmit={() => {
      setBusy(true)
      setError('')
      const work = reauthenticate ? apiSession.reauthenticate(password) : apiSession.login(identifier, password)
      void work.then(() => {
        setPassword('')
        if (!reauthenticate) window.location.hash = apiSession.getSnapshot().phase === 'unverified' ? '#acceso/verificacion' : '#resumen'
        else if (window.location.hash.startsWith('#acceso')) window.location.hash = '#cuenta'
      }).catch((cause: unknown) => {
        setPassword('')
        if (!reauthenticate && cause instanceof ApiError && cause.code === 'SECOND_FACTOR_REQUIRED') {
          window.location.hash = '#acceso/segundo-factor'
          return
        }
        setError(cause instanceof ApiError && cause.status === 401 ? 'El usuario o la contraseña no coinciden.' :
          cause instanceof Error ? cause.message : 'No se pudo iniciar sesión.')
      }).finally(() => setBusy(false))
    }}>
      {!reauthenticate && <label>Teléfono o correo<input required value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" maxLength={254} /></label>}
      <label>Contraseña<input required autoFocus={reauthenticate} value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="current-password" maxLength={128} /></label>
    </PortalForm>
    {reauthenticate && <button type="button" disabled={busy} onClick={() => { window.location.hash = '#acceso' }}>Iniciar sesión de nuevo</button>}
  </>
}
