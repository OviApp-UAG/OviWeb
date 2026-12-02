import { useState } from 'react'
import { apiSession } from '../../api/browserSession'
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
      const work = reauthenticate ? apiSession.reauthenticate(password) : apiSession.login(identifier.trim(), password)
      void work.then(() => {
        const phase = apiSession.getSnapshot().phase
        if (!reauthenticate && phase !== 'mfa') window.location.hash = phase === 'unverified' ? '#acceso/verificacion' : '#resumen'
        if (reauthenticate && window.location.hash.startsWith('#acceso')) window.location.hash = '#cuenta'
      }).catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'No se pudo iniciar sesión.')
      }).finally(() => {
        setPassword('')
        setBusy(false)
      })
    }}>
      {!reauthenticate && <label>Teléfono o correo<input required value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" maxLength={254} /></label>}
      <label>Contraseña<input required autoFocus={reauthenticate} value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="current-password" maxLength={128} /></label>
    </PortalForm>
    {reauthenticate && <button type="button" disabled={busy} onClick={() => { window.location.hash = '#acceso' }}>Iniciar sesión de nuevo</button>}
  </>
}
