import { useState } from 'react'
import { apiSession, localAuth } from '../../api/browserSession'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import styles from './Access.module.css'

type AccessChallenge = { challenge_id: string; code: string }

export function RecoveryForm() {
  const [challenge, setChallenge] = useState<AccessChallenge>()
  const [busy, setBusy] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [error, setError] = useState('')

  async function submit(form: FormData) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (challenge) {
        const password = String(form.get('password'))
        if (password !== form.get('confirmation')) {
          setError('Las contraseñas deben coincidir.')
          return
        }
        await localAuth.finishRecovery(challenge.challenge_id, String(form.get('code')).trim(), password)
        setChallenge(undefined)
        setCompleted(true)
      } else {
        const identifier = String(form.get('identifier')).trim()
        setChallenge(await localAuth.startRecovery(identifier))
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo restablecer la contraseña.')
    } finally {
      setBusy(false)
    }
  }

  if (completed) return <p role="status" className={styles.registrationHint}>Contraseña actualizada. Ya puedes volver a iniciar sesión.</p>

  return <>
    {challenge && <p role="status" className={styles.registrationHint}>Código de recuperación <strong>{challenge.code}</strong></p>}
    {error && <p role="alert" className={styles.registrationError}>{error}</p>}
    <PortalForm key={challenge?.challenge_id ?? 'contact'} action={challenge ? 'Guardar nueva contraseña' : 'Obtener código'}
      submitting={busy} onSubmit={(event) => void submit(new FormData(event.currentTarget))}>
      {challenge ? <>
        <label>Código de recuperación<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={20} required /></label>
        <label>Nueva contraseña<input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
        <label>Confirma la nueva contraseña<input name="confirmation" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
      </> : <label>Teléfono o correo<input name="identifier" autoComplete="username" maxLength={254} required /></label>}
    </PortalForm>
    {challenge && <button type="button" disabled={busy} onClick={() => { setChallenge(undefined); setError('') }}>Cambiar contacto</button>}
  </>
}

export function SecondFactorForm() {
  const code = localAuth.getChallengeCode()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!code) return <p className={styles.registrationHint}>Inicia sesión para obtener un código de acceso.</p>

  async function submit(form: FormData) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await localAuth.completeSecondFactor(String(form.get('code')).trim())
      window.location.hash = apiSession.getSnapshot().phase === 'unverified' ? '#acceso/verificacion' : '#resumen'
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo confirmar el segundo factor.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <p role="status" className={styles.registrationHint}>Código de acceso <strong>{code}</strong></p>
    {error && <p role="alert" className={styles.registrationError}>{error}</p>}
    <PortalForm action="Confirmar acceso" submitting={busy} onSubmit={(event) => void submit(new FormData(event.currentTarget))}>
      <label>Código de acceso<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={20} required /></label>
    </PortalForm>
  </>
}
