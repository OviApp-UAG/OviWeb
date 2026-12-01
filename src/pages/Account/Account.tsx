import { Profile, Sessions, Invitations } from '../Connected/AccountActions'
import { accountRoutes } from '../../app/routes'
import type { AccountView } from '../../app/routes'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import ui from '../../components/ui/ui.module.css'
import { ConnectedPrivacy } from './ConnectedPrivacy'
import styles from './Account.module.css'

export function Account({ view }: { view: AccountView }) {
  return (
    <main id="cuenta" className={ui.page} tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div><h1>Mi cuenta</h1><p>Perfil, acceso y privacidad en el portal institucional.</p></div>
      </header>
      <nav className={ui.sectionNav} aria-label="Secciones de mi cuenta">
        {Object.entries(accountRoutes).map(([href, item]) => (
          <a key={href} href={href} aria-current={view === item.view ? 'page' : undefined}>{item.label}</a>
        ))}
      </nav>
      {view === 'profile' && <Profile />}
      {view === 'security' && <div className={styles.grid}>
        <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="password-title">
          <h2 id="password-title">Cambiar contraseña</h2>
          <PortalForm action="Guardar contraseña" unavailable="El cambio de contraseña todavía no está disponible en este portal.">
            <label>Contraseña actual<input type="password" autoComplete="current-password" /></label>
            <label>Nueva contraseña<input type="password" autoComplete="new-password" minLength={15} maxLength={128} /></label>
          </PortalForm>
        </section>
        <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="contact-title">
          <h2 id="contact-title">Cambiar datos de contacto</h2>
          <PortalForm action="Solicitar cambio" unavailable="El cambio de contacto todavía no está disponible en este portal.">
            <label>Contacto<select><option>Correo electrónico</option><option>Teléfono</option></select></label>
            <label>Nuevo correo o teléfono<input /></label>
          </PortalForm>
        </section>
        <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="mfa-title">
          <h2 id="mfa-title">Autenticador</h2>
          <PortalForm action="Configurar segundo factor" unavailable="La configuración del autenticador todavía no está disponible.">
            <label>Código del autenticador<input inputMode="numeric" autoComplete="one-time-code" /></label>
          </PortalForm>
        </section>
        <Sessions />
      </div>}
      {view === 'invitations' && <Invitations />}
      {view === 'privacy' && <ConnectedPrivacy />}
    </main>
  )
}
