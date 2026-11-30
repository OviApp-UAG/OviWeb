import { useRef, useState, type FormEvent } from 'react'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import styles from './Access.module.css'
import { registerAccount } from './registration'

const localRegistration = import.meta.env.DEV && import.meta.env.VITE_LOCAL_REGISTRATION === true
const cloudTestRegistration = window.location.origin === 'https://oviweb.onrender.com'
const testRegistration = localRegistration || cloudTestRegistration
const configuredVersion = import.meta.env.VITE_PRIVACY_NOTICE_VERSION?.trim()
const noticeUrl = import.meta.env.VITE_PRIVACY_NOTICE_URL?.trim()
const publishedNotice = configuredVersion && !configuredVersion.toLowerCase().startsWith('dev-') &&
  noticeUrl && /^https:\/\/[^\s/]+/i.test(noticeUrl)
const noticeVersion = cloudTestRegistration ? '0.1'
  : localRegistration ? configuredVersion || 'dev-provisional-0'
  : publishedNotice ? configuredVersion : undefined

export function RegistrationForm() {
  const pending = useRef(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [accountId, setAccountId] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    if (pending.current || !noticeVersion) return

    const form = new FormData(event.currentTarget)
    if (!form.has('privacy_accepted')) return

    pending.current = true
    setSubmitting(true)
    setError('')
    try {
      const id = await registerAccount({
        nombre: String(form.get('nombre')).trim(),
        telefono: String(form.get('telefono')).trim(),
        email: String(form.get('email')).trim(),
        password: String(form.get('password')),
        privacy_notice_version: noticeVersion,
        privacy_accepted: true,
      })
      setAccountId(id)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Ocurrió un error al crear la cuenta.')
    } finally {
      pending.current = false
      setSubmitting(false)
    }
  }

  if (accountId) {
    return <div className={styles.registrationResult} role="status">
      <strong>Cuenta registrada</strong>
      <p>Ya puedes iniciar sesión con el correo o teléfono y la contraseña que registraste.</p>
      <a href="#acceso">Iniciar sesión</a>
      <p>Referencia de la cuenta <code>{accountId}</code></p>
    </div>
  }

  return <PortalForm
    action={submitting ? 'Creando cuenta…' : 'Crear cuenta'}
    onSubmit={submit}
    submitting={submitting}
    unavailable={noticeVersion ? undefined : 'El registro requiere un aviso de privacidad vigente.'}
  >
    <label>Nombre<input name="nombre" autoComplete="name" required minLength={2} maxLength={120} /></label>
    <label>Teléfono<input name="telefono" type="tel" autoComplete="tel" placeholder="+523312345678" pattern="\+[1-9][0-9]{1,14}" title="Incluye el código de país y escribe el número sin espacios." required /></label>
    <label>Correo electrónico<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
    <label>Contraseña<input name="password" type="password" autoComplete="new-password" minLength={15} maxLength={128} required aria-describedby="registration-password-hint" />
      <small id="registration-password-hint" className={styles.registrationHint}>Usa al menos 15 caracteres.</small>
    </label>
    {testRegistration && <p className={styles.registrationHint}>Registro de prueba. Usa datos ficticios. La cuenta se guarda en la base de datos del entorno de prueba.</p>}
    <label>
      <input name="privacy_accepted" type="checkbox" required />
      {testRegistration ? <span>
        Leí el <a href="/aviso-privacidad-pruebas.html" target="_blank" rel="noreferrer">aviso de privacidad para pruebas v0.1</a> y acepto guardar los datos ficticios de esta cuenta.
      </span> : <span>
        Acepto el {publishedNotice ? <a href={noticeUrl} target="_blank" rel="noreferrer">aviso de privacidad</a> : 'aviso de privacidad'}.
      </span>}
    </label>
    {error && <p className={styles.registrationError} role="alert">{error}</p>}
  </PortalForm>
}
