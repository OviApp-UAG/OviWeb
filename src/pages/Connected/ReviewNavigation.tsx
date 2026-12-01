import ui from '../../components/ui/ui.module.css'

const sections = [
  { id: 'affiliations', href: '#solicitudes', label: 'Altas y bajas' },
  { id: 'corrections', href: '#solicitudes/correcciones', label: 'Correcciones' },
  { id: 'duplicates', href: '#solicitudes/duplicados', label: 'Posibles duplicados' },
  { id: 'births', href: '#solicitudes/partos', label: 'Capturas de parto' },
  { id: 'sync', href: '#solicitudes/sincronizacion', label: 'Revisión de sincronización' },
] as const

export function ReviewNavigation({ current }: { current: (typeof sections)[number]['id'] }) {
  return <nav className={ui.sectionNav} aria-label="Bandejas de revisión">
    {sections.map(({ id, href, label }) => <a key={id} href={href} aria-current={id === current ? 'page' : undefined}>{label}</a>)}
  </nav>
}
