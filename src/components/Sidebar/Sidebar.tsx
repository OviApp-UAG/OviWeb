import { useState } from 'react'
import { apiSession } from '../../api/browserSession'
import logo from '../../assets/logo.png'
import type { Membership } from '../../api/types'
import { canReviewRecords, hasGrant } from '../../app/workspace'
import styles from './Sidebar.module.css'

const icons = {
  summary: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  requests: 'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7',
  ranches: 'M3 10l9-7 9 7 M5 9v12h14V9 M9 21v-7h6v7',
  affiliations: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M8 12l3 3 5-6',
  team: 'M4 4h16v16H4z M8 8h1 M12 8h4 M8 12h1 M12 12h4 M8 16h1 M12 16h4',
  history: 'M3 12a9 9 0 1 0 2.6-6.4L3 8 M3 3v5h5 M12 7v5l3 2',
  data: 'M4 3v17h17 M8 16v-4 M13 16V8 M18 16V5',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M9.3 9a2.8 2.8 0 0 1 5.4 1c0 1.8-2.7 2.3-2.7 4 M12 17h.01',
  access: 'M14 4h6v16h-6 M3 12h12 M11 8l4 4-4 4',
  profile: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z M6 18a6.5 6.5 0 0 1 12 0',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
}

const navigation = [
  { icon: 'requests', label: 'Solicitudes', href: '#solicitudes' },
  { icon: 'ranches', label: 'Ranchos afiliados', href: '#ranchos-afiliados' },
  { icon: 'affiliations', label: 'Afiliaciones', href: '#afiliaciones' },
  { icon: 'team', label: 'Equipo', href: '#equipo' },
  { icon: 'history', label: 'Historial', href: '#historial' },
  { icon: 'data', label: 'Reportes y datos', href: '#datos' },
] as const

function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  )
}

export function Sidebar({ active = 'summary', membership }: {
  active?: 'summary' | 'account' | (typeof navigation)[number]['icon']
  membership?: Membership
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [error, setError] = useState('')
  const readShared = hasGrant(membership, 'affiliation.read_shared')
  const readArchive = hasGrant(membership, 'affiliation.read_frozen_archive')
  const resolveAffiliation = hasGrant(membership, 'affiliation.resolve')
  const readTeam = hasGrant(membership, 'vinculo.read')
  const manageTeam = hasGrant(membership, 'vinculo.manage_institutional_members')
  const indicators = hasGrant(membership, 'animal.read') || hasGrant(membership, 'finance.view')
  const exports = hasGrant(membership, 'export.read_allowed')
  const visible = {
    requests: resolveAffiliation || canReviewRecords(membership),
    ranches: readShared || readArchive,
    affiliations: resolveAffiliation,
    team: membership?.profile === 'ASSOCIATION_ADMIN' && (readTeam || manageTeam),
    history: readShared,
    data: readShared && (indicators || exports),
  }
  const destinations = {
    requests: resolveAffiliation ? '#solicitudes' : '#solicitudes/correcciones',
    ranches: readShared ? '#ranchos-afiliados' : '#ranchos-afiliados/archivo',
    team: readTeam ? '#equipo' : '#equipo/invitaciones',
    data: indicators ? '#datos' : '#datos/exportaciones',
  }

  return (
    <aside className={styles.sidebar} aria-label="Barra lateral">
      <div className={styles.sidebarBrand}>
        <a href={membership ? '#resumen' : '#cuenta'} aria-label={membership ? 'OviApp, ir al Resumen' : 'OviApp, ir a Mi cuenta'} onClick={() => setMenuOpen(false)}>
          <img src={logo} alt="" width="50" height="50" />
        </a>
        <button className={styles.menuToggle} type="button" aria-label="Menú principal" aria-expanded={menuOpen} aria-controls="sidebar-content" onClick={() => setMenuOpen(!menuOpen)}>
          <Icon name="menu" />
        </button>
      </div>
      <div className={`${styles.sidebarContent}${menuOpen ? ' ' + styles.sidebarContentOpen : ''}`} id="sidebar-content">
        <nav className={styles.sidebarNav} aria-label="Navegación principal">
          <ul>
            {membership && <li>
              <a className={styles.sidebarItem} href="#resumen" aria-current={active === 'summary' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
                <Icon name="summary" /> Resumen
              </a>
            </li>}
            {navigation.filter((item) => visible[item.icon]).map((item) => (
              <li key={item.icon}>
                <a className={styles.sidebarItem} href={item.icon in destinations ? destinations[item.icon as keyof typeof destinations] : item.href}
                  aria-current={active === item.icon ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
                  <Icon name={item.icon} /> {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.sidebarFooter}>
          <a className={styles.sidebarItem} href="#cuenta/privacidad" onClick={() => setMenuOpen(false)}><Icon name="help" /> Privacidad y contacto</a>
          <button className={styles.sidebarItem} type="button" disabled={closing} onClick={() => { setClosing(true); void apiSession.logout().then(() => { window.location.hash = '#acceso' }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'No se pudo cerrar la sesión.')).finally(() => setClosing(false)) }}><Icon name="access" /> {closing ? 'Cerrando sesión…' : 'Cerrar sesión'}</button>
          {error && <p role="alert">{error}</p>}
          <a className={`${styles.sidebarItem} ${styles.sidebarProfile}`} href="#cuenta" aria-current={active === 'account' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
            <Icon name="profile" /> Mi cuenta
          </a>
        </div>
      </div>
    </aside>
  )
}
