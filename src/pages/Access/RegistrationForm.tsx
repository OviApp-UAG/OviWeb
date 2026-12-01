import { useRef, useState, type FormEvent } from 'react'
import { localAuth } from '../../api/browserSession'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import styles from './Access.module.css'

export function RegistrationForm() {
  const pending = useRef(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [registered, setRegistered] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    if (pending.current) return

    const form = new FormData(event.currentTarget)
    if (!form.has('privacy_accepted')) return

    pending.current = true
    setSubmitting(true)
    setError('')
    try {
      await localAuth.register({
        nombre: String(form.get('nombre')).trim(),
        telefono: String(form.get('telefono')).trim(),
        email: String(form.get('email')).trim(),
        password: String(form.get('password')),
      })
      setRegistered(true)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Ocurrió un error al crear la cuenta.')
    } finally {
      pending.current = false
      setSubmitting(false)
    }
  }

  if (registered) {
    return <div className={styles.registrationResult} role="status">
      <strong>Cuenta registrada</strong>
      <p>Ya puedes iniciar sesión con el correo o teléfono y la contraseña que registraste.</p>
      <a href="#acceso">Iniciar sesión</a>
    </div>
  }

  return <PortalForm
    action={submitting ? 'Creando cuenta…' : 'Crear cuenta'}
    onSubmit={submit}
    submitting={submitting}
  >
    <label>Nombre<input name="nombre" autoComplete="name" required minLength={2} maxLength={120} /></label>
    <label>Teléfono<input name="telefono" type="tel" autoComplete="tel" placeholder="+523312345678" pattern="\+[1-9][0-9]{1,14}" title="Incluye el código de país y escribe el número sin espacios." required /></label>
    <label>Correo electrónico<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
    <label>Contraseña<input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required aria-describedby="registration-password-hint" />
      <small id="registration-password-hint" className={styles.registrationHint}>Usa al menos 8 caracteres.</small>
    </label>
    <label>
      <input name="privacy_accepted" type="checkbox" required />
      <span>Leí el <a href="/aviso-privacidad-pruebas.html" target="_blank" rel="noreferrer">aviso de privacidad</a> y acepto guardar estos datos para administrar mi cuenta.</span>
    </label>
    {error && <p className={styles.registrationError} role="alert">{error}</p>}
  </PortalForm>
}
