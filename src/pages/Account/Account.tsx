import { Profile, Sessions, Invitations } from '../Connected/AccountActions'
import { accountRoutes } from '../../app/routes'
import type { AccountView } from '../../app/routes'
import ui from '../../components/ui/ui.module.css'
import { ConnectedPrivacy } from './ConnectedPrivacy'
import styles from './Account.module.css'

const unavailableSecurity = [
  { id: 'password-title', title: 'Cambiar contraseña', message: 'El cambio de contraseña aún no está disponible desde el portal.' },
  { id: 'contact-title', title: 'Cambiar datos de contacto', message: 'El cambio de teléfono o correo aún no está disponible desde el portal.' },
  { id: 'mfa-title', title: 'Autenticador', message: 'La configuración de un segundo factor aún no está disponible desde el portal.' },
]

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
        {unavailableSecurity.map(({ id, title, message }) => <section key={id} className={`${ui.panel} ${styles.panel}`} aria-labelledby={id}>
          <h2 id={id}>{title}</h2>
          <p>{message}</p>
        </section>)}
        <Sessions />
      </div>}
      {view === 'invitations' && <Invitations />}
      {view === 'privacy' && <ConnectedPrivacy />}
    </main>
  )
}
