import type { AccessView } from '../../app/routes'
import logo from '../../assets/logo.png'
import ui from '../../components/ui/ui.module.css'
import { RegistrationForm } from './RegistrationForm'
import { apiSession } from '../../api/browserSession'
import { SessionForm } from './SessionForm'
import { VerificationForm } from './VerificationForm'
import styles from './Access.module.css'

const views = {
  login: { title: 'Iniciar sesión' },
  register: { title: 'Crear cuenta' },
  verify: { title: 'Verificar contacto' },
  mfa: { title: 'No se pudo completar el acceso' },
  reauth: { title: 'Confirmar sesión' },
}

export function Access({ view }: { view: AccessView | 'mfa' }) {
  const details = views[view]
  return (
    <main id="acceso" className={styles.page} tabIndex={-1}>
      <section className={`${ui.panel} ${styles.card}`} aria-labelledby="access-title">
        <header className={styles.brand}>
          <img src={logo} alt="" width="52" height="52" />
          <span>OviApp · Portal de asociación</span>
        </header>
        <div className={styles.content}>
          <h1 id="access-title">{details.title}</h1>
          {view === 'register' && <RegistrationForm />}
          {(view === 'login' || view === 'reauth') && <SessionForm key={view} reauthenticate={view === 'reauth'} />}
          {view === 'verify' && <VerificationForm />}
          {view === 'mfa' && <>
            <p role="alert" className={styles.registrationError}>Esta cuenta requiere un segundo factor. Contacta al responsable de acceso del portal.</p>
            <button type="button" onClick={() => { window.location.hash = '#acceso'; apiSession.cancelMfa() }}>Volver al inicio de sesión</button>
          </>}
          {view !== 'mfa' && <nav className={styles.links} aria-label="Opciones de acceso">
            {view === 'login' ? <a href="#acceso/registro">Crear cuenta</a> : <a href="#acceso">Volver al inicio de sesión</a>}
          </nav>}
        </div>
      </section>
    </main>
  )
}
