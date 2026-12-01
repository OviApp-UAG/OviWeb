import { useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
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
      canReview={['ASSOCIATION_ADMIN', 'EVALUATOR_TECH'].includes(membership.profile)} /> :
      <div><p>Para consultar el portal necesitas un vínculo activo con una asociación.</p>
        <a href="#cuenta/invitaciones">Consultar invitaciones de asociaciones</a></div>}
  </main>
}

function SummaryCounts({ associationId, permissions, canReview }: { associationId: string; permissions: string[]; canReview: boolean }) {
  const [revision, setRevision] = useState(0)
  const base = `/associations/${encodeURIComponent(associationId)}`
  const ranchGrant = permissions.includes('affiliation.read_shared')
  const affiliationGrant = permissions.includes('affiliation.resolve')
  const reviewGrant = canReview && permissions.includes('correction.resolve')
  const ranches = useResource<unknown[]>(ranchGrant ? `${base}/ranches/?page_size=1&affiliation_status=ACTIVE` : undefined, revision)
  const affiliations = useResource<unknown[]>(affiliationGrant ? `${base}/affiliation-requests/?page_size=1&status=PENDING` : undefined, revision)
  const corrections = useResource<unknown[]>(reviewGrant ? `${base}/correction-requests/?page_size=1&status=PENDING` : undefined, revision)
  const duplicates = useResource<unknown[]>(reviewGrant ? `${base}/duplicate-reviews/?page_size=1&status=UNDER_REVIEW` : undefined, revision)
  const births = useResource<unknown[]>(reviewGrant ? `${base}/birth-reviews/?page_size=1` : undefined, revision)
  const cards = [
    { allowed: ranchGrant, label: 'Ranchos con afiliación activa', href: '#ranchos-afiliados', resource: ranches },
    { allowed: affiliationGrant, label: 'Altas y bajas pendientes', href: '#solicitudes', resource: affiliations },
    { allowed: reviewGrant, label: 'Correcciones pendientes', href: '#solicitudes/correcciones', resource: corrections },
    { allowed: reviewGrant, label: 'Posibles duplicados por revisar', href: '#solicitudes/duplicados', resource: duplicates },
    { allowed: reviewGrant, label: 'Capturas de parto por revisar', href: '#solicitudes/partos', resource: births },
  ].filter(({ allowed }) => allowed)
  if (!cards.length) return <p>Tu perfil no tiene acceso a los conteos de esta asociación.</p>
  return <dl className={styles.summaryMetrics} aria-label="Conteos de la asociación activa">
    {cards.map(({ label, href, resource }) => <div key={href} className={styles.metric}>
      <dt><a href={href}>{label}</a></dt>
      <dd>{resource.result?.meta.pagination?.total_items?.toLocaleString('es-MX') ?? '—'}</dd>
      {(resource.loading || resource.error) && <dd><ResourceState loading={resource.loading} error={resource.error}
        retry={() => setRevision((value) => value + 1)} /></dd>}
    </div>)}
  </dl>
}
