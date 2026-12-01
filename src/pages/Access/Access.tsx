import type { AccessView } from '../../app/routes'
import logo from '../../assets/logo.png'
import ui from '../../components/ui/ui.module.css'
import { RegistrationForm } from './RegistrationForm'
import { SessionForm } from './SessionForm'
import { VerificationForm } from './VerificationForm'
import styles from './Access.module.css'

const views = {
  login: { title: 'Iniciar sesión' },
  register: { title: 'Crear cuenta' },
  verify: { title: 'Verificar contacto' },
  recover: { title: 'Recuperar cuenta', unavailable: 'La recuperación de cuenta aún no está disponible en el portal.' },
  recoverConfirm: { title: 'Restablecer contraseña', unavailable: 'El restablecimiento de contraseña aún no está disponible en el portal.' },
  mfa: { title: 'Segundo factor', unavailable: 'El segundo factor de autenticación aún no está disponible en el portal.' },
  reauth: { title: 'Confirmar sesión' },
}

export function Access({ view }: { view: AccessView }) {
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
          {'unavailable' in details && <p className={styles.registrationHint}>{details.unavailable}</p>}
          <nav className={styles.links} aria-label="Opciones de acceso">
            {view === 'login' ? <><a href="#acceso/recuperacion">Olvidé mi contraseña</a><a href="#acceso/registro">Crear cuenta</a></> : <a href="#acceso">Volver al inicio de sesión</a>}
          </nav>
        </div>
      </section>
    </main>
  )
}
