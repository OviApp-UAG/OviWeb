import { useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import ui from '../../components/ui/ui.module.css'
import { ResourceState } from '../Connected/ResourceState'
import styles from './Dashboard.module.css'

export function ConnectedSummary({ associationId, name }: { associationId?: string; name?: string }) {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const membership = session.user?.memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === associationId)
  const permissions = Array.isArray(membership?.permissions) ? membership.permissions : []
  return <main className={ui.page} id="resumen" tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>{name || 'Asociación'}</h1><p>Revisa los trámites pendientes y consulta los ranchos afiliados.</p></div></header>
    {associationId && membership ? <SummaryCounts associationId={associationId} permissions={permissions}
      canReview={['ASSOCIATION_ADMIN', 'EVALUATOR_TECH'].includes(membership.profile)} /> :
      <p>Tu cuenta no tiene una asociación activa.</p>}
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
    { allowed: affiliationGrant, label: 'Solicitudes de afiliación pendientes', href: '#solicitudes', resource: affiliations },
    { allowed: reviewGrant, label: 'Correcciones pendientes', href: '#solicitudes/correcciones', resource: corrections },
    { allowed: reviewGrant, label: 'Posibles duplicados por revisar', href: '#solicitudes/duplicados', resource: duplicates },
    { allowed: reviewGrant, label: 'Capturas de parto por revisar', href: '#solicitudes/partos', resource: births },
    { allowed: ranchGrant, label: 'Ranchos con afiliación activa', href: '#ranchos-afiliados', resource: ranches },
  ].filter(({ allowed }) => allowed)
  if (!cards.length) return <p>Tu perfil no tiene acceso a los conteos de esta asociación.</p>
  return <section aria-labelledby="association-overview">
    <h2 className={styles.overviewTitle} id="association-overview">Panel de trabajo</h2>
    <div className={styles.metricGrid}>
      {cards.map(({ label, href, resource }) => <article key={href} className={`${ui.panel} ${styles.metric}`}>
        <a href={href}>
          <span className={styles.metricNumber}>{resource.result?.meta.pagination?.total_items?.toLocaleString('es-MX') ?? '—'}</span>
          <span>{label}</span><span aria-hidden="true">→</span>
        </a>
        <ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
      </article>)}
    </div>
  </section>
}
