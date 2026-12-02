import { useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import { canReviewRecords, hasGrant } from '../../app/workspace'
import ui from '../../components/ui/ui.module.css'
import { ResourceState } from '../Connected/ResourceState'
import styles from '../../components/SummaryMetrics/SummaryMetrics.module.css'

export function ConnectedSummary({ associationId }: { associationId?: string }) {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const membership = session.user?.memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === associationId)
  const permissions = Array.isArray(membership?.permissions) ? membership.permissions : []
  return <main className={ui.page} id="resumen" tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Resumen</h1><p>Expedientes y revisiones pendientes de la asociación activa.</p></div></header>
    {associationId && membership ? <SummaryCounts associationId={associationId} permissions={permissions}
      canReview={canReviewRecords(membership)} /> :
      <div><p>Para consultar el portal necesitas un vínculo activo con una asociación.</p>
        <a href="#cuenta/invitaciones">Consultar invitaciones de asociaciones</a></div>}
    {hasGrant(membership, 'affiliation.read_shared') && <p><a href="#historial">Consultar movimientos por rancho</a></p>}
  </main>
}

function SummaryCounts({ associationId, permissions, canReview }: { associationId: string; permissions: string[]; canReview: boolean }) {
  const base = `/associations/${encodeURIComponent(associationId)}`
  const ranchGrant = permissions.includes('affiliation.read_shared')
  const affiliationGrant = permissions.includes('affiliation.resolve')
  const cards = [
    { allowed: ranchGrant, label: 'Ranchos afiliados', href: '#ranchos-afiliados', path: '/ranches/?page_size=1' },
    { allowed: affiliationGrant, label: 'Altas y bajas pendientes', href: '#solicitudes', path: '/affiliation-requests/?page_size=1&status=PENDING' },
    { allowed: canReview, label: 'Correcciones pendientes', href: '#solicitudes/correcciones', path: '/correction-requests/?page_size=1&status=PENDING' },
    { allowed: canReview, label: 'Posibles duplicados por revisar', href: '#solicitudes/duplicados', path: '/duplicate-reviews/?page_size=1&status=UNDER_REVIEW' },
    { allowed: canReview, label: 'Capturas de parto por revisar', href: '#solicitudes/partos', path: '/birth-reviews/?page_size=1' },
  ].filter(({ allowed }) => allowed)
  if (!cards.length) return <p>Tu perfil no tiene acceso a los conteos de esta asociación.</p>
  return <dl className={styles.summaryMetrics} aria-label="Conteos de la asociación activa">
    {cards.map(({ path, ...card }) => <SummaryCount key={card.href} {...card} path={`${base}${path}`} />)}
  </dl>
}

function SummaryCount({ label, href, path }: { label: string; href: string; path: string }) {
  const [revision, setRevision] = useState(0)
  const resource = useResource<unknown[]>(path, revision)
  const total = resource.result?.meta.pagination?.total_items
  return <div className={styles.metric}>
    <dt><a href={href}>{label}</a></dt>
    <dd>{resource.loading || resource.error ? <ResourceState {...resource} retry={() => setRevision((value) => value + 1)} /> :
      total?.toLocaleString('es-MX') ?? 'Total no disponible'}</dd>
  </div>
}
