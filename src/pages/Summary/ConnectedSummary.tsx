import { useState } from 'react'
import type { Membership, RanchData } from '../../api/types'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import { canReviewRecords, hasGrant } from '../../app/workspace'
import { ActivityPanel } from '../../components/ActivityPanel/ActivityPanel'
import { PendingRequests } from '../../components/PendingRequests/PendingRequests'
import metrics from '../../components/SummaryMetrics/SummaryMetrics.module.css'
import ui from '../../components/ui/ui.module.css'
import { getSummaryPeriod } from '../../features/association/period'
import { requestHref } from '../../features/association/requests'
import type { PendingRequest } from '../../features/association/types'
import { ResourceState } from '../Connected/ResourceState'
import { auditEventTitle, type AuditEvent } from '../InstitutionalHistory/auditEvent'
import { requestKind, type AffiliationRequest } from '../Requests/affiliationRequests'
import { correctionKinds, type CorrectionRequest } from '../Requests/correctionRequests'
import styles from './Summary.module.css'

type ReviewPreview = { id: string; association_id: string; ranch_id: string; ranch_name?: string; created_at: string; madre_folio?: string | null }

const periodFormat = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const numberFormat = new Intl.NumberFormat('es-MX')
const requestTypes: Readonly<Record<string, string>> = {
  AFFILIATION: 'Afiliación', WITHDRAWAL: 'Baja', DUPLICATE: 'Duplicado', BIRTH_REVIEW: 'Captura de parto',
}

function previewRow(
  row: { id: string; ranch_id: string; ranch_name?: string | null },
  kind: string, title: string, receivedAt: string, href: string, reference?: string | null,
): PendingRequest {
  const name = requestTypes[kind] ?? 'Corrección'
  return {
    id: `${kind}:${row.id}`, title, reference: reference ?? '', receivedAt, href,
    type: { id: name, name, pluralName: name },
    ranch: { id: row.ranch_id, name: row.ranch_name || 'Rancho sin nombre disponible' },
    firstAttentionOverdue: false,
  }
}

export function ConnectedSummary({ associationId }: { associationId?: string }) {
  const session = useSession()
  const membership = session.user?.memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === associationId)
  if (session.phase !== 'authenticated') return null
  if (associationId && membership) return <AssociationSummary associationId={associationId} membership={membership} />
  return <main className={ui.page} id="resumen" tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Resumen</h1><p>Solicitudes y expedientes de la asociación.</p></div></header>
    <p>Para consultar el portal necesitas un vínculo activo con una asociación.</p>
    <a href="#cuenta/invitaciones">Consultar invitaciones de asociaciones</a>
  </main>
}

function AssociationSummary({ associationId, membership }: { associationId: string; membership: Membership }) {
  const [currentPeriod] = useState(getSummaryPeriod)
  const [period, setPeriod] = useState(currentPeriod)
  const [revision, setRevision] = useState(0)
  const [year, month] = currentPeriod.split('-').map(Number)
  const periods = Array.from({ length: 12 }, (_, offset) =>
    new Date(Date.UTC(year, month - 1 - offset, 1)).toISOString().slice(0, 7))
  const base = `/associations/${encodeURIComponent(associationId)}`
  const canReadRanches = hasGrant(membership, 'affiliation.read_shared')
  const canResolveAffiliations = hasGrant(membership, 'affiliation.resolve')
  const canReview = canReviewRecords(membership)
  const ranches = useResource<RanchData[]>(canReadRanches ? `${base}/ranches/?page_size=100` : undefined, revision)
  const affiliations = useResource<AffiliationRequest[]>(canResolveAffiliations ? `${base}/affiliation-requests/?page_size=10&status=PENDING` : undefined, revision)
  const corrections = useResource<CorrectionRequest[]>(canReview ? `${base}/correction-requests/?page_size=10&status=PENDING` : undefined, revision)
  const duplicates = useResource<ReviewPreview[]>(canReview ? `${base}/duplicate-reviews/?page_size=10&status=UNDER_REVIEW` : undefined, revision)
  const births = useResource<ReviewPreview[]>(canReview ? `${base}/birth-reviews/?page_size=10` : undefined, revision)
  const requestSources = [
    ...(canResolveAffiliations ? [{ label: 'altas y bajas', resource: affiliations }] : []),
    ...(canReview ? [
      { label: 'correcciones', resource: corrections },
      { label: 'duplicados', resource: duplicates },
      { label: 'capturas de parto', resource: births },
    ] : []),
  ]
  const counts = requestSources.map(({ resource }) => resource.result?.meta.pagination?.total_items)
  const pendingCount = counts.length && counts.every((count) => count !== undefined)
    ? counts.reduce<number>((sum, count) => sum + (count ?? 0), 0)
    : undefined
  const reviewCounts = [corrections, duplicates, births].map((resource) => resource.result?.meta.pagination?.total_items)
  const reviewCount = canReview && reviewCounts.every((count) => count !== undefined)
    ? reviewCounts.reduce<number>((sum, count) => sum + (count ?? 0), 0)
    : undefined
  const rows = [
    ...(affiliations.result?.data ?? []).filter((row) => row.association_id === associationId).map((row) =>
      previewRow(row, row.kind, requestKind(row.kind), row.requested_at, requestHref(row.id, associationId))),
    ...(corrections.result?.data ?? []).filter((row) => !('association_id' in row) || row.association_id === associationId).map((row) =>
      previewRow(row, row.kind, correctionKinds[row.kind], row.created_at, '#solicitudes/correcciones')),
    ...(duplicates.result?.data ?? []).filter((row) => row.association_id === associationId).map((row) =>
      previewRow(row, 'DUPLICATE', 'Posible duplicado de parto', row.created_at, '#solicitudes/duplicados', row.madre_folio)),
    ...(births.result?.data ?? []).filter((row) => row.association_id === associationId).map((row) =>
      previewRow(row, 'BIRTH_REVIEW', 'Captura de parto por revisar', row.created_at, '#solicitudes/partos', row.madre_folio)),
  ].filter(({ receivedAt }) => Number.isFinite(Date.parse(receivedAt)))
    .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt))
  const loading = requestSources.some(({ resource }) => resource.loading)
  const error = requestSources.find(({ resource }) => resource.error)?.resource.error ?? ranches.error
  const retry = () => setRevision((value) => value + 1)

  return <main className={ui.page} id="resumen" tabIndex={-1}>
    <header className={ui.pageHeader}>
      <div><h1>Resumen</h1><p>Solicitudes y expedientes de la asociación.</p></div>
      {canReadRanches && <label className={styles.periodFilter}>Periodo de actividad
        <select value={period} onChange={(event) => setPeriod(event.target.value)}>
          {periods.map((value) => <option key={value} value={value}>{periodFormat.format(new Date(`${value}-01T00:00:00Z`))}</option>)}
        </select>
      </label>}
    </header>
    {(canReadRanches || requestSources.length > 0) && <dl className={metrics.summaryMetrics} aria-label="Conteos de la asociación activa">
      {canReadRanches && <Metric label="Ranchos compartidos" total={ranches.result?.meta.pagination?.total_items} className={metrics.metricRanches} />}
      {requestSources.length > 0 && <Metric label="Trámites por atender" total={pendingCount} note={
        requestSources.flatMap(({ label, resource }) => {
          const total = resource.result?.meta.pagination?.total_items
          return total === undefined ? [] : [`${numberFormat.format(total)} ${label}`]
        }).join(' · ')
      } />}
      {canReview && <Metric label="Revisiones de registros" total={reviewCount} className={metrics.metricOverdue} note="Incluidas en los trámites por atender." />}
    </dl>}
    <ResourceState loading={loading} error={error} retry={retry} />
    <div className={canReadRanches && requestSources.length > 0 ? styles.summaryGrid : undefined}>
      {requestSources.length > 0 && <PendingRequests data={rows.length || (!loading && !error) ? { pendingRequests: rows } : undefined}
        showAssignment={false} preview />}
      {canReadRanches && <RecentRanchActivity base={base} period={period}
        ranches={ranches.result?.data.filter((ranch) => ranch.affiliation?.association_id === associationId) ?? []} revision={revision} />}
    </div>
    {!canReadRanches && !requestSources.length && <p>Tu perfil no tiene acceso a los conteos de esta asociación.</p>}
  </main>
}

function Metric({ label, total, note, className }: { label: string; total?: number; note?: string; className?: string }) {
  return <div className={`${metrics.metric}${className ? ` ${className}` : ''}`}>
    <dt>{label}</dt><dd>{total === undefined ? '—' : numberFormat.format(total)}</dd>
    {note && <dd className={metrics.metricNote}>{note}</dd>}
  </div>
}

function RecentRanchActivity({ base, period, ranches, revision }: {
  base: string; period: string; ranches: RanchData[]; revision: number
}) {
  const [ranchId, setRanchId] = useState('')
  const [retry, setRetry] = useState(0)
  const ranch = ranches.find(({ id }) => id === ranchId) ?? ranches[0]
  const [year, month] = period.split('-').map(Number)
  const params = new URLSearchParams({
    page_size: '4', fecha_desde: `${period}-01`,
    fecha_hasta: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10),
  })
  const events = useResource<AuditEvent[]>(ranch ? `${base}/ranches/${encodeURIComponent(ranch.id)}/audit-events/?${params}` : undefined, revision + retry)
  return <ActivityPanel context={ranch ? `Movimientos compartidos de ${ranch.nombre}` : 'Movimientos compartidos por rancho'}
    controls={<div className={styles.activityControls}>
      {ranches.length > 1 && <label>Rancho
        <select value={ranch?.id ?? ''} onChange={(event) => setRanchId(event.target.value)}>
          {ranches.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
        </select>
      </label>}
      <a href="#historial">Consultar historial institucional</a>
    </div>}
    status={events.loading || events.error ? <ResourceState {...events} retry={() => setRetry((value) => value + 1)} /> : undefined}
    activity={events.result?.data.filter(({ fecha_registro }) => Number.isFinite(Date.parse(fecha_registro))).map((event) => ({
      id: event.id, occurredAt: event.fecha_registro, description: auditEventTitle(event),
      context: event.actor_name || undefined,
    }))} />
}
