import { useSession } from '../../api/useSession'
import { dataRoutes, type DataView } from '../../app/routes'
import ui from '../../components/ui/ui.module.css'

export function DataNavigation({ view, associationId }: {
  view: DataView | 'inventory' | 'imports' | 'nutrition'; associationId?: string
}) {
  const { user } = useSession()
  const institutional = user?.memberships.find(({ scope_type, scope_id }) => scope_type === 'ASSOCIATION' && scope_id === associationId)
  const permissions = Array.isArray(institutional?.permissions) ? institutional.permissions : []
  if (!permissions.includes('affiliation.read_shared')) return null
  const visible: Record<DataView, boolean> = {
    indicators: permissions.includes('animal.read') || permissions.includes('finance.view'),
    exports: permissions.includes('export.read_allowed'),
    offline: permissions.includes('animal.read'),
  }
  const links = Object.entries(dataRoutes).filter(([, item]) => item.view === view || visible[item.view])
  if (links.length < 2) return null
  return <nav className={ui.sectionNav} aria-label="Reportes y datos">
    {links.map(([href, item]) => <a key={href} href={href} aria-current={view === item.view ? 'page' : undefined}>{item.label}</a>)}
  </nav>
}
