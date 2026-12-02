import { useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import type { AuthChallenge } from '../../api/types'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import styles from './Access.module.css'

export function RecoveryForm() {
  const [stage, setStage] = useState<'request' | 'complete'>('request')
  const [challenge, setChallenge] = useState<AuthChallenge>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(false)

  return <>
    {stage === 'complete' && <p role="status" className={styles.registrationHint}>
      Si podemos verificar la cuenta, recibirás instrucciones en el correo de recuperación registrado.
    </p>}
    {error && <p role="alert" className={styles.registrationError}>{error}</p>}
    <PortalForm key={stage} action={stage === 'request' ? 'Solicitar recuperación' : 'Guardar contraseña'} submitting={busy} onSubmit={(event) => {
      if (pending.current) return
      const form = new FormData(event.currentTarget)
      const read = (name: string) => String(form.get(name) ?? '')
      pending.current = true
      setBusy(true)
      setError('')
      const work = async () => {
        if (stage === 'request') {
          const result = await apiSession.requestRecovery(read('identifier').trim())
          setChallenge(result)
          setStage('complete')
          return
        }
        if (read('password') !== read('confirm_password')) throw new ApiError(400, 'Las contraseñas deben coincidir.')
        if (!challenge) throw new ApiError(400, 'No se pudo comprobar el código. Solicita nuevamente la recuperación.')
        await apiSession.completeRecovery(challenge, read('code'), read('password'), read('recovery_code') || undefined)
        setChallenge(undefined)
        window.location.hash = '#acceso'
      }
      void work().catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'No se pudo completar la recuperación.')
      }).finally(() => {
        pending.current = false
        setBusy(false)
      })
    }}>
      {stage === 'request'
        ? <label>Teléfono o correo<input name="identifier" required autoComplete="username" maxLength={254} /></label>
        : <>
          <label>Código de recuperación recibido<input name="code" required autoComplete="one-time-code" maxLength={128} /></label>
          <label>Código de respaldo del autenticador, si corresponde<input name="recovery_code" maxLength={128} autoComplete="off" /></label>
          <label>Nueva contraseña<input name="password" type="password" autoComplete="new-password" minLength={15} maxLength={128} required /></label>
          <label>Confirma la nueva contraseña<input name="confirm_password" type="password" autoComplete="new-password" minLength={15} maxLength={128} required /></label>
        </>}
    </PortalForm>
    {stage === 'complete' && <button type="button" disabled={busy} onClick={() => {
      setChallenge(undefined)
      setError('')
      setStage('request')
    }}>Solicitar otro código</button>}
  </>
}
