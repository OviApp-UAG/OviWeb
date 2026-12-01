import type { AccessView } from '../../app/routes'
import logo from '../../assets/logo.png'
import ranchPhoto from '../../assets/ranch-login.webp'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import ui from '../../components/ui/ui.module.css'
import { RegistrationForm } from './RegistrationForm'
import { SessionForm } from './SessionForm'
import { VerificationForm } from './VerificationForm'
import styles from './Access.module.css'

const views = {
  login: { title: 'Iniciar sesión', action: 'Entrar', note: 'El acceso se habilitará cuando OviAPI gestione la sesión.' },
  register: { title: 'Crear cuenta', action: 'Crear cuenta', note: '' },
  verify: { title: 'Verificar contacto', action: 'Verificar código', note: 'La verificación requiere un código emitido por OviAPI.' },
  recover: { title: 'Recuperar cuenta', action: 'Solicitar recuperación', note: 'La recuperación se habilitará cuando OviAPI gestione los códigos.' },
  recoverConfirm: { title: 'Restablecer contraseña', action: 'Cambiar contraseña', note: 'La recuperación requiere un código emitido por OviAPI.' },
  mfa: { title: 'Segundo factor', action: 'Verificar código', note: 'La verificación requiere un desafío de acceso emitido por OviAPI.' },
  reauth: { title: 'Confirmar sesión', action: 'Continuar', note: 'Se requiere una sesión activa para confirmar tu identidad.' },
}

export function Access({ view }: { view: AccessView }) {
  const { title, action, note } = views[view]
  const showPhoto = view === 'login' || view === 'register'
  return (
    <main id="acceso" className={`${styles.page}${showPhoto ? ' ' + styles.withPhoto : ''}`} tabIndex={-1}>
      <section className={`${ui.panel} ${styles.card}`} aria-labelledby="access-title">
        <header className={styles.brand}>
          <img src={logo} alt="" width="42" height="42" />
          <span>OviApp</span>
        </header>
        <div className={styles.content}>
          <h1 id="access-title">{title}</h1>
          {view === 'login' && <p className={styles.intro}>Tu rancho, tu rebaño y los trámites con tu asociación.</p>}
          {view === 'register' ? <RegistrationForm /> : view === 'login' || view === 'reauth' ? <SessionForm key={view} reauthenticate={view === 'reauth'} /> : view === 'verify' ? <VerificationForm /> : <PortalForm key={view} action={action} unavailable={note}>
            {view === 'recover' && <label>Teléfono o correo<input autoComplete="username" /></label>}
            {(view === 'recoverConfirm' || view === 'mfa') && (
              <label>{view === 'mfa' ? 'Código del autenticador' : 'Código de verificación'}<input inputMode="numeric" autoComplete="one-time-code" /></label>
            )}
            {view === 'recoverConfirm' && <label>Nueva contraseña<input type="password" autoComplete="new-password" minLength={15} maxLength={128} /></label>}
          </PortalForm>}
          <nav className={styles.links} aria-label="Opciones de acceso">
            {view === 'login' ? <span>¿Es tu primera vez? <a href="#acceso/registro">Crea tu cuenta</a></span> : <a href="#acceso">Volver al inicio de sesión</a>}
            {view === 'recover' && <a href="#acceso/recuperacion/confirmar">Ya tengo un código</a>}
          </nav>
        </div>
      </section>
      {showPhoto && <div className={styles.photo}><img src={ranchPhoto} alt="" width="833" height="1250" /></div>}
    </main>
  )
}
