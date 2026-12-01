import { Profile, Sessions, Invitations } from '../Connected/AccountActions'
import { accountRoutes } from '../../app/routes'
import type { AccountView } from '../../app/routes'
import ui from '../../components/ui/ui.module.css'
import { ConnectedPrivacy } from './ConnectedPrivacy'

export function Account({ view }: { view: AccountView }) {
  return (
    <main id="cuenta" className={ui.page} tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div><h1>Mi cuenta</h1><p>Consulta tu perfil, tus sesiones y las invitaciones que recibiste.</p></div>
      </header>
      <nav className={ui.sectionNav} aria-label="Secciones de mi cuenta">
        {Object.entries(accountRoutes).map(([href, item]) => (
          <a key={href} href={href} aria-current={view === item.view ? 'page' : undefined}>{item.label}</a>
        ))}
      </nav>
      {view === 'profile' && <Profile />}
      {view === 'security' && <Sessions />}
      {view === 'invitations' && <Invitations />}
      {view === 'privacy' && <ConnectedPrivacy />}
    </main>
  )
}
