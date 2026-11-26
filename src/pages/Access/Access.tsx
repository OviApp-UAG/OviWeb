import type { AccessView } from '../../app/routes'
import logo from '../../assets/logo.png'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import ui from '../../components/ui/ui.module.css'
import styles from './Access.module.css'

const views = {
  login: { title: 'Iniciar sesión', action: 'Entrar', note: 'El acceso se habilitará cuando OviAPI gestione la sesión.' },
  register: { title: 'Crear cuenta', action: 'Crear cuenta', note: 'El registro requiere un aviso de privacidad vigente y conexión con OviAPI.' },
  verify: { title: 'Verificar contacto', action: 'Verificar código', note: 'La verificación requiere un código emitido por OviAPI.' },
  recover: { title: 'Recuperar cuenta', action: 'Solicitar recuperación', note: 'La recuperación se habilitará cuando OviAPI gestione los códigos.' },
  recoverConfirm: { title: 'Restablecer contraseña', action: 'Cambiar contraseña', note: 'La recuperación requiere un código emitido por OviAPI.' },
  mfa: { title: 'Segundo factor', action: 'Verificar código', note: 'La verificación requiere un desafío de acceso emitido por OviAPI.' },
  reauth: { title: 'Confirmar sesión', action: 'Continuar', note: 'Se requiere una sesión activa para confirmar tu identidad.' },
}

export function Access({ view }: { view: AccessView }) {
  const { title, action, note } = views[view]
  return (
    <main id="acceso" className={styles.page} tabIndex={-1}>
      <section className={`${ui.panel} ${styles.card}`} aria-labelledby="access-title">
        <header className={styles.brand}>
          <img src={logo} alt="" width="52" height="52" />
          <span>OviApp · Portal de asociación</span>
        </header>
        <div className={styles.content}>
          <h1 id="access-title">{title}</h1>
          <PortalForm key={view} action={action} unavailable={note}>
            {(view === 'login' || view === 'recover') && <label>Teléfono o correo<input autoComplete="username" /></label>}
            {(view === 'login' || view === 'reauth') && <label>Contraseña<input type="password" autoComplete="current-password" /></label>}
            {view === 'register' && <>
              <label>Nombre<input autoComplete="name" /></label>
              <label>Teléfono<input type="tel" autoComplete="tel" /></label>
              <label>Correo electrónico<input type="email" autoComplete="email" /></label>
              <label>Contraseña<input type="password" autoComplete="new-password" minLength={15} maxLength={128} /></label>
              <label><input type="checkbox" /> Acepto el aviso de privacidad</label>
            </>}
            {(view === 'verify' || view === 'recoverConfirm' || view === 'mfa') && (
              <label>{view === 'mfa' ? 'Código del autenticador' : 'Código de verificación'}<input inputMode="numeric" autoComplete="one-time-code" /></label>
            )}
            {view === 'recoverConfirm' && <label>Nueva contraseña<input type="password" autoComplete="new-password" minLength={15} maxLength={128} /></label>}
          </PortalForm>
          <nav className={styles.links} aria-label="Opciones de acceso">
            {view === 'login' ? <><a href="#acceso/recuperacion">Olvidé mi contraseña</a><a href="#acceso/registro">Crear cuenta</a></> : <a href="#acceso">Volver al inicio de sesión</a>}
            {view === 'recover' && <a href="#acceso/recuperacion/confirmar">Ya tengo un código</a>}
            {view === 'register' && <a href="#cuenta/privacidad">Aviso de privacidad</a>}
          </nav>
        </div>
      </section>
      <a className={styles.back} href="#resumen">Volver al portal</a>
    </main>
  )
}
