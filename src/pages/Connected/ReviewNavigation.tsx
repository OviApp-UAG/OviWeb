import ui from '../../components/ui/ui.module.css'
import { useSession } from '../../api/useSession'
import { canReviewRecords, hasGrant } from '../../app/workspace'

const sections = [
  { id: 'affiliations', href: '#solicitudes', label: 'Altas y bajas' },
  { id: 'affiliationHistory', href: '#afiliaciones', label: 'Historial de trámites' },
  { id: 'corrections', href: '#solicitudes/correcciones', label: 'Correcciones' },
  { id: 'duplicates', href: '#solicitudes/duplicados', label: 'Posibles duplicados' },
  { id: 'births', href: '#solicitudes/partos', label: 'Capturas de parto' },
] as const

export function ReviewNavigation({ current, associationId }: { current: (typeof sections)[number]['id']; associationId?: string }) {
  const session = useSession()
  const membership = session.user?.memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === associationId)
  const visible = sections.filter(({ id }) => id === 'affiliations' || id === 'affiliationHistory'
    ? hasGrant(membership, 'affiliation.resolve') : canReviewRecords(membership))
  if (!visible.length) return null
  return <nav className={ui.sectionNav} aria-label="Bandejas de revisión">
    {visible.map(({ id, href, label }) => <a key={id} href={href} aria-current={id === current ? 'page' : undefined}>{label}</a>)}
  </nav>
}
