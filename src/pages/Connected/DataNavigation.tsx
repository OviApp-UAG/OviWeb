import { useSession } from '../../api/useSession'
import { dataRoutes, type DataView } from '../../app/routes'
import ui from '../../components/ui/ui.module.css'

export function DataNavigation({ view, scope = 'owned', associationId }: {
  view: DataView; scope?: 'owned' | 'association'; associationId?: string
}) {
  const { user } = useSession()
  const memberships = user?.memberships ?? []
  const ranches = memberships.filter(({ scope_type }) => scope_type === 'RANCH')
  const ownRanches = ranches.filter(({ profile }) => profile === 'OWNER')
  const institutional = memberships.find(({ scope_type, scope_id }) => scope_type === 'ASSOCIATION' && scope_id === associationId)
  const shared = institutional?.permissions.includes('affiliation.read_shared')
  const visible: Record<DataView, boolean> = scope === 'association' ? {
    indicators: Boolean(shared && ['animal.read', 'finance.view'].some((code) => institutional?.permissions.includes(code))),
    exports: Boolean(shared && institutional?.permissions.includes('export.read_allowed')),
    inventory: false, imports: false, nutrition: false, offline: false,
  } : {
    indicators: ownRanches.some(({ permissions }) => ['animal.read', 'finance.view', 'finance.capture', 'finance.close'].some((code) => permissions.includes(code))),
    exports: ownRanches.some(({ permissions }) => permissions.includes('export.read_allowed')),
    inventory: ranches.some(({ permissions }) => permissions.includes('animal.read')),
    imports: ranches.some(({ permissions }) => permissions.includes('data.import')),
    nutrition: ranches.some(({ permissions }) => permissions.includes('nutrition.read')),
    offline: false,
  }
  const links = Object.entries(dataRoutes).filter(([, item]) => item.view === view || visible[item.view])
  if (links.length < 2) return null
  return <nav className={ui.sectionNav} aria-label="Reportes y datos">
    {links.map(([href, item]) => <a key={href} href={['indicators', 'exports'].includes(item.view) ? `${href}?espacio=${scope === 'association' ? 'asociacion' : 'rancho'}` : href}
      aria-current={view === item.view ? 'page' : undefined}>{item.label}</a>)}
  </nav>
}
