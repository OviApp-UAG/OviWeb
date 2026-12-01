import { useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { useSession } from '../../api/useSession'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import ui from '../../components/ui/ui.module.css'
import styles from './Account.module.css'

type Challenge = { challenge_id: string; code: string }

function useSecurityAction() {
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function clearFeedback() {
    setError('')
    setNotice('')
  }

  async function run(work: () => Promise<string | void>) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    clearFeedback()
    try {
      const message = await work()
      if (message) setNotice(message)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el cambio.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return { busy, run, clearFeedback, error, notice }
}

function SecurityFeedback({ notice, error }: { notice: string; error: string }) {
  return <>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </>
}

function CurrentPassword() {
  return <label>Contraseña actual<input name="password" type="password" autoComplete="current-password" maxLength={128} required /></label>
}

function ConfirmationCode() {
  return <label>Código de confirmación<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={20} required /></label>
}

export function PasswordChangeForm() {
  const { busy, run, notice, error } = useSecurityAction()
  return <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="password-title">
    <h2 id="password-title">Cambiar contraseña</h2>
    <PortalForm action="Guardar contraseña" submitting={busy} onSubmit={(event) => {
      const form = event.currentTarget
      const values = new FormData(form)
      void run(async () => {
        const newPassword = String(values.get('new_password'))
        if (newPassword !== values.get('confirmation')) throw new Error('Las contraseñas deben coincidir.')
        await apiSession.request('/auth/password/change/', { method: 'POST', body: {
          password: String(values.get('password')), new_password: newPassword,
        } })
        form.reset()
        return 'Contraseña actualizada.'
      })
    }}>
      <CurrentPassword />
      <label>Nueva contraseña<input name="new_password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
      <label>Confirma la nueva contraseña<input name="confirmation" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
    </PortalForm>
    <SecurityFeedback notice={notice} error={error} />
  </section>
}

export function ContactChangeForm() {
  const [channel, setChannel] = useState<'phone' | 'email'>('phone')
  const [challenge, setChallenge] = useState<Challenge>()
  const { busy, run, clearFeedback, notice, error } = useSecurityAction()
  return <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="contact-title">
    <h2 id="contact-title">Cambiar datos de contacto</h2>
    {challenge && <p role="status">Código de confirmación <strong>{challenge.code}</strong></p>}
    <PortalForm key={challenge?.challenge_id ?? 'contact'} action={challenge ? 'Guardar contacto' : 'Obtener código'} submitting={busy} onSubmit={(event) => {
      const values = new FormData(event.currentTarget)
      void run(async () => {
        if (challenge) {
          await apiSession.request('/auth/contact/confirm/', { method: 'POST', body: {
            challenge_id: challenge.challenge_id, code: String(values.get('code')).trim(),
          } })
          setChallenge(undefined)
          await apiSession.reloadUser()
          return 'Datos de contacto actualizados.'
        }
        const { data } = await apiSession.request<Challenge>('/auth/contact/change/', { method: 'POST', body: {
          password: String(values.get('password')), channel, contact: String(values.get('contact')).trim(),
        } })
        setChallenge(data)
      })
    }}>
      {challenge ? <ConfirmationCode /> : <>
        <CurrentPassword />
        <label>Contacto<select value={channel} onChange={(event) => setChannel(event.target.value === 'email' ? 'email' : 'phone')}>
          <option value="phone">Teléfono</option><option value="email">Correo electrónico</option>
        </select></label>
        {channel === 'phone' ?
          <label key="phone">Nuevo teléfono<input name="contact" type="tel" autoComplete="tel" pattern="\+[1-9][0-9]{1,14}" maxLength={16} required /></label> :
          <label key="email">Nuevo correo electrónico<input name="contact" type="email" autoComplete="email" maxLength={254} required /></label>}
      </>}
    </PortalForm>
    {challenge && <button type="button" className={ui.textAction} disabled={busy} onClick={() => { setChallenge(undefined); clearFeedback() }}>Cancelar cambio</button>}
    <SecurityFeedback notice={notice} error={error} />
  </section>
}

export function SecondFactorSettings() {
  const { user } = useSession()
  const enabled = user?.mfa_enabled === true
  const [challenge, setChallenge] = useState<Challenge>()
  const { busy, run, clearFeedback, notice, error } = useSecurityAction()
  return <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="mfa-title">
    <h2 id="mfa-title">Segundo factor</h2>
    <p>{enabled ? 'Tu cuenta solicita un código adicional al iniciar sesión.' : 'Activa un paso adicional al iniciar sesión.'}</p>
    {challenge && <p role="status">Código de confirmación <strong>{challenge.code}</strong></p>}
    <PortalForm key={challenge?.challenge_id ?? String(enabled)}
      action={challenge ? 'Activar segundo factor' : enabled ? 'Desactivar segundo factor' : 'Obtener código'} submitting={busy}
      onSubmit={(event) => {
        const values = new FormData(event.currentTarget)
        void run(async () => {
          if (challenge) {
            await apiSession.request('/auth/mfa/confirm/', { method: 'POST', body: {
              challenge_id: challenge.challenge_id, code: String(values.get('code')).trim(),
            } })
            setChallenge(undefined)
            await apiSession.reloadUser()
            return 'Segundo factor activado.'
          }
          const body = { password: String(values.get('password')) }
          if (enabled) {
            await apiSession.request('/auth/mfa/disable/', { method: 'POST', body })
            await apiSession.reloadUser()
            return 'Segundo factor desactivado.'
          }
          const { data } = await apiSession.request<Challenge>('/auth/mfa/start/', { method: 'POST', body })
          setChallenge(data)
        })
      }}>
      {challenge ? <ConfirmationCode /> : <CurrentPassword />}
    </PortalForm>
    {challenge && <button type="button" className={ui.textAction} disabled={busy} onClick={() => { setChallenge(undefined); clearFeedback() }}>Cancelar activación</button>}
    <SecurityFeedback notice={notice} error={error} />
  </section>
}
