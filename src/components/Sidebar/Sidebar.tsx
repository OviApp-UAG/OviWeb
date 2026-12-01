import { useState } from 'react'
import { apiSession } from '../../api/browserSession'
import logo from '../../assets/logo.png'
import type { Membership } from '../../api/types'
import type { Workspace } from '../../app/workspace'
import { canReviewRanchCaptures, canReviewRecords, canViewOwnAffiliations, hasGrant, reportEntry } from '../../app/workspace'
import styles from './Sidebar.module.css'

const icons = {
  summary: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  requests: 'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7',
  ranches: 'M3 10l9-7 9 7 M5 9v12h14V9 M9 21v-7h6v7',
  affiliations: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M8 12l3 3 5-6',
  team: 'M4 4h16v16H4z M8 8h1 M12 8h4 M8 12h1 M12 12h4 M8 16h1 M12 16h4',
  history: 'M3 12a9 9 0 1 0 2.6-6.4L3 8 M3 3v5h5 M12 7v5l3 2',
  data: 'M4 3v17h17 M8 16v-4 M13 16V8 M18 16V5',
  access: 'M14 4h6v16h-6 M3 12h12 M11 8l4 4-4 4',
  profile: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z M6 18a6.5 6.5 0 0 1 12 0',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
}

type Section = 'summary' | 'ranches' | 'requests' | 'affiliations' | 'team' | 'history' | 'data' | 'inventory' | 'sync' | 'account'
type NavItem = { section: Section; icon: keyof typeof icons; label: string; href: string; visible?: boolean }

function workspaceNavigation(workspace: Workspace, association: Membership | undefined, ranches: readonly Membership[]): NavItem[] {
  const canResolveAffiliations = hasGrant(association, 'affiliation.resolve')
  const canReadShared = hasGrant(association, 'affiliation.read_shared')
  const ranchCan = (grant: string) => ranches.some((ranch) => hasGrant(ranch, grant))
  const reports = reportEntry(workspace, workspace === 'producer' ? ranches : association ? [association] : [])
  if (workspace === 'producer') return [
    { section: 'summary', icon: 'summary', label: 'Inicio', href: '#mi-rancho' },
    { section: 'ranches', icon: 'ranches', label: 'Mis ranchos', href: '#ranchos-propios' },
    { section: 'inventory', icon: 'affiliations', label: 'Mis animales', href: '#datos/inventario', visible: ranchCan('animal.read') },
    { section: 'affiliations', icon: 'requests', label: 'Mis afiliaciones', href: '#afiliaciones/propias', visible: ranches.some(canViewOwnAffiliations) },
    { section: 'sync', icon: 'history', label: 'Capturas por revisar', href: '#solicitudes/sincronizacion', visible: ranches.some(canReviewRanchCaptures) },
    ...(reports ? [{ section: 'data', icon: 'data', label: 'Reportes y datos', href: reports } as const] : []),
  ]
  return [
    { section: 'summary', icon: 'summary', label: 'Inicio', href: '#resumen' },
    { section: 'ranches', icon: 'ranches', label: 'Ranchos afiliados', href: '#ranchos-afiliados', visible: canReadShared },
    { section: 'requests', icon: 'requests', label: 'Solicitudes', href: canResolveAffiliations ? '#solicitudes' : '#solicitudes/correcciones',
      visible: canResolveAffiliations || canReviewRecords(association) },
    { section: 'team', icon: 'team', label: 'Equipo', href: hasGrant(association, 'vinculo.read') ? '#equipo' : '#equipo/invitaciones',
      visible: association?.profile === 'ASSOCIATION_ADMIN' && (hasGrant(association, 'vinculo.read') || hasGrant(association, 'vinculo.manage_institutional_members')) },
    { section: 'history', icon: 'history', label: 'Historial', href: '#historial', visible: canReadShared },
    ...(reports ? [{ section: 'data', icon: 'data', label: 'Reportes y datos', href: reports } as const] : []),
  ]
}

function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  )
}

export function Sidebar({ active = 'summary', workspace, name, associationMembership, ranchMemberships }: {
  active?: Section
  workspace: Workspace
  name?: string
  associationMembership?: Membership
  ranchMemberships: readonly Membership[]
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [error, setError] = useState('')
  const navigation = workspaceNavigation(workspace, associationMembership, ranchMemberships)
  const current = workspace === 'association' && active === 'affiliations' ? 'requests' : active

  return (
    <aside className={styles.sidebar} aria-label="Barra lateral">
      <div className={styles.sidebarBrand}>
        <a className={styles.brandLink} href={navigation[0].href} onClick={() => setMenuOpen(false)}>
          <img src={logo} alt="" width="40" height="40" />
          OviApp
        </a>
        <button className={styles.menuToggle} type="button" aria-label="Menú principal" aria-expanded={menuOpen} aria-controls="sidebar-content" onClick={() => setMenuOpen(!menuOpen)}>
          <Icon name="menu" />
        </button>
      </div>
      <div className={`${styles.sidebarContent}${menuOpen ? ' ' + styles.sidebarContentOpen : ''}`} id="sidebar-content">
        <nav className={styles.sidebarNav} aria-label="Navegación principal">
          <ul>
            {navigation.filter((item) => item.visible !== false).map((item) => (
              <li key={item.section}>
                <a className={styles.sidebarItem} href={item.href} aria-current={current === item.section ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
                  <Icon name={item.icon} /> {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.sidebarFooter}>
          <a className={styles.sidebarItem} href="#cuenta" aria-current={active === 'account' ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
            <Icon name="profile" /><span>{name && <strong>{name}</strong>} Mi cuenta</span>
          </a>
          <button className={styles.sidebarItem} type="button" disabled={closing} onClick={() => { setClosing(true); void apiSession.logout().then(() => { window.location.hash = '#acceso' }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'No se pudo cerrar la sesión.')).finally(() => setClosing(false)) }}><Icon name="access" /> {closing ? 'Cerrando sesión…' : 'Cerrar sesión'}</button>
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
    </aside>
  )
}
