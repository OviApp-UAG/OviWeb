import { useState } from 'react'
import logo from '../../assets/logo.png'
import styles from './Sidebar.module.css'

const icons = {
  summary: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  requests: 'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7',
  ranches: 'M3 10l9-7 9 7 M5 9v12h14V9 M9 21v-7h6v7',
  affiliations: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M8 12l3 3 5-6',
  team: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z M20 21v-2a4 4 0 0 0-3-4 M16 3.1a4 4 0 0 1 0 7.8',
  history: 'M3 12a9 9 0 1 0 2.6-6.4L3 8 M3 3v5h5 M12 7v5l3 2',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M9.3 9a2.8 2.8 0 0 1 5.4 1c0 1.8-2.7 2.3-2.7 4 M12 17h.01',
  settings: 'M9 3h6l.6 2.7 2 .9 2.5-.9 2 3.5-2 1.8v2l2 1.8-2 3.5-2.5-.9-2 .9L15 21H9l-.6-2.7-2-.9-2.5.9-2-3.5 2-1.8v-2l-2-1.8 2-3.5 2.5.9 2-.9L9 3Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  profile: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z M6 18a6.5 6.5 0 0 1 12 0',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
}

const navigation = [
  { icon: 'requests', label: 'Solicitudes', demoHref: '#solicitudes' },
  { icon: 'ranches', label: 'Ranchos afiliados', demoHref: '#ranchos-afiliados' },
  { icon: 'affiliations', label: 'Afiliaciones', demoHref: '#afiliaciones' },
  { icon: 'team', label: 'Equipo' },
  { icon: 'history', label: 'Historial', demoHref: '#actividad' },
] as const

function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  )
}

export function Sidebar({ demo = false, active = 'summary' }: { demo?: boolean; active?: 'summary' | (typeof navigation)[number]['icon'] }) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <aside className={styles.sidebar} aria-label="Barra lateral">
      <div className={styles.sidebarBrand}>
        <a href="#resumen" aria-label="OviApp, ir al Resumen" onClick={() => setMenuOpen(false)}>
          <img src={logo} alt="" width="50" height="50" />
        </a>
        <button className={styles.menuToggle} type="button" aria-label="Menú principal" aria-expanded={menuOpen} aria-controls="sidebar-content" onClick={() => setMenuOpen(!menuOpen)}>
          <Icon name="menu" />
        </button>
      </div>
      <div className={`${styles.sidebarContent}${menuOpen ? ' ' + styles.sidebarContentOpen : ''}`} id="sidebar-content">
        <nav className={styles.sidebarNav} aria-label="Navegación principal">
          <ul>
            <li>
              <a className={styles.sidebarItem} href="#resumen" aria-current={active === 'summary' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
                <Icon name="summary" /> Resumen
              </a>
            </li>
            {navigation.map((item) => (
              <li key={item.icon}>
                {demo && 'demoHref' in item ? (
                  <a className={styles.sidebarItem} href={item.demoHref} aria-current={active === item.icon ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
                    <Icon name={item.icon} /> {item.label}
                  </a>
                ) : (
                  <button className={styles.sidebarItem} type="button" disabled><Icon name={item.icon} /> {item.label}</button>
                )}
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.sidebarFooter}>
          <button className={styles.sidebarItem} type="button" disabled><Icon name="help" /> Ayuda</button>
          <button className={styles.sidebarItem} type="button" disabled><Icon name="settings" /> Configuración de la cuenta</button>
          <button className={`${styles.sidebarItem} ${styles.sidebarProfile}`} type="button" disabled><Icon name="profile" /> Usuario y perfil actual</button>
        </div>
      </div>
    </aside>
  )
}
