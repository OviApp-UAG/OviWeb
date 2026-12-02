import { useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import type { AuthChallenge, ContactKind } from '../../api/types'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import ui from '../../components/ui/ui.module.css'
import styles from './Account.module.css'

function useSecurityOperation() {
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function submit(form: HTMLFormElement, work: (values: FormData) => Promise<void>) {
    if (pending.current) return
    const values = new FormData(form)
    pending.current = true
    setBusy(true)
    setError('')
    void work(values).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'No se pudo confirmar la operación.')
    }).finally(() => {
      for (const input of form.querySelectorAll<HTMLInputElement>('input[type="password"], input[name="totp_code"], input[name="code"]')) input.value = ''
      pending.current = false
      setBusy(false)
    })
  }

  return { busy, error, submit, clearError: () => setError('') }
}

function CurrentCredentials() {
  return <>
    <label>Contraseña actual
      <input name="current_password" required type="password" autoComplete="current-password" maxLength={128} />
    </label>
    <label>Código del autenticador, si está configurado
      <input name="totp_code" inputMode="numeric" autoComplete="one-time-code" maxLength={128} />
    </label>
  </>
}

function read(values: FormData, name: string) {
  return String(values.get(name) ?? '')
}

export function PasswordChange() {
  const { busy, error, submit } = useSecurityOperation()
  return <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="password-title">
    <h2 id="password-title">Cambiar contraseña</h2>
    <p>El cambio cierra las sesiones de tu cuenta. Iniciarás sesión con la nueva contraseña.</p>
    <PortalForm action="Cambiar contraseña" submitting={busy} onSubmit={(event) => submit(event.currentTarget, async (values) => {
      const current = read(values, 'current_password')
      const next = read(values, 'new_password')
      if (next !== read(values, 'confirm_password')) throw new ApiError(400, 'Las contraseñas deben coincidir.')
      await apiSession.reauthenticate(current, read(values, 'totp_code') || undefined)
      await apiSession.changePassword(current, next)
      window.location.hash = '#acceso'
    })}>
      <CurrentCredentials />
      <label>Nueva contraseña
        <input name="new_password" required type="password" autoComplete="new-password" minLength={15} maxLength={128} />
      </label>
      <label>Confirma la nueva contraseña
        <input name="confirm_password" required type="password" autoComplete="new-password" minLength={15} maxLength={128} />
      </label>
    </PortalForm>
    {error && <p role="alert">{error}</p>}
  </section>
}

export function ContactChange() {
  const { busy, error, submit, clearError } = useSecurityOperation()
  const [kind, setKind] = useState<ContactKind>('PHONE')
  const [challenge, setChallenge] = useState<AuthChallenge>()
  const [notice, setNotice] = useState('')

  return <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="contact-title">
    <h2 id="contact-title">Cambiar datos de contacto</h2>
    <PortalForm key={challenge?.challenge_id ?? 'request'} action={challenge ? 'Confirmar cambio' : 'Solicitar código'} submitting={busy}
      onSubmit={(event) => submit(event.currentTarget, async (values) => {
        if (challenge) {
          await apiSession.confirmContactChange(challenge, read(values, 'code'))
          setChallenge(undefined)
          setNotice('Contacto actualizado.')
          try {
            await apiSession.reloadUser()
          } catch {
            setNotice('Contacto actualizado. No se pudo volver a cargar el perfil.')
          }
        } else {
          setNotice('')
          await apiSession.reauthenticate(read(values, 'current_password'), read(values, 'totp_code') || undefined)
          const result = await apiSession.requestContactChange(kind, read(values, 'contact').trim())
          setChallenge(result)
          setNotice('Escribe el código recibido en el nuevo contacto.')
        }
      })}>
      {challenge ? <label>Código de verificación
        <input name="code" required autoComplete="one-time-code" inputMode="numeric" maxLength={128} />
      </label> : <>
        <label>Contacto
          <select value={kind} onChange={(event) => setKind(event.target.value === 'EMAIL' ? 'EMAIL' : 'PHONE')}>
            <option value="PHONE">Teléfono</option>
            <option value="EMAIL">Correo electrónico</option>
          </select>
        </label>
        {kind === 'PHONE' ? <label key={kind}>Nuevo teléfono con código de país
          <input name="contact" required type="tel" autoComplete="tel" pattern="\+[1-9][0-9]{1,14}" maxLength={16} />
        </label> : <label key={kind}>Nuevo correo electrónico
          <input name="contact" required type="email" autoComplete="email" maxLength={254} />
        </label>}
        <CurrentCredentials />
      </>}
    </PortalForm>
    {challenge && <button type="button" disabled={busy} onClick={() => {
      setChallenge(undefined)
      setNotice('')
      clearError()
    }}>Solicitar otro código</button>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}
