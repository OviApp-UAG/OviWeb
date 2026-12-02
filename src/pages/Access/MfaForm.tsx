import { useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { useSession } from '../../api/useSession'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import styles from './Access.module.css'

export function MfaForm() {
  const { mfaChallenge } = useSession()
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!mfaChallenge) return <a href="#acceso">Iniciar sesión para solicitar el segundo factor</a>

  return <>
    <p className={styles.registrationHint}>Escribe el código vigente de tu aplicación de autenticación.</p>
    {error && <p role="alert" className={styles.registrationError}>{error}</p>}
    <PortalForm action="Confirmar segundo factor" submitting={busy} onSubmit={(event) => {
      if (pending.current) return
      const form = event.currentTarget
      const code = String(new FormData(form).get('code') ?? '')
      pending.current = true
      setBusy(true)
      setError('')
      void apiSession.completeMfa(code).then(() => {
        window.location.hash = apiSession.getSnapshot().phase === 'unverified' ? '#acceso/verificacion' : '#resumen'
      }).catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'No se pudo verificar el segundo factor.')
      }).finally(() => {
        form.reset()
        pending.current = false
        setBusy(false)
      })
    }}>
      <label>Código del autenticador<input name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={128} /></label>
    </PortalForm>
    <button type="button" disabled={busy} onClick={() => {
      window.location.hash = '#acceso'
      apiSession.cancelMfa()
    }}>Volver al inicio de sesión</button>
  </>
}
