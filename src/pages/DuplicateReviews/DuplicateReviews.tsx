import { useEffect, useRef, useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { ReviewEvidenceLink } from '../Connected/ReviewEvidenceLink'
import { ReviewNavigation } from '../Connected/ReviewNavigation'
import { ReviewResolutionForm } from '../Connected/ReviewResolutionForm'
import { duplicateDecisions, duplicateResolutionMessage, duplicateResolutionPath, duplicateReviewsPath, duplicateStatuses } from './duplicateData'
import type { BirthSubmission, DuplicateReview, DuplicateStatus } from './duplicateData'
import styles from './DuplicateReviews.module.css'

const dateTime = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
const sexLabel: Record<string, string> = { MALE: 'Macho', FEMALE: 'Hembra', UNDETERMINED: 'Sin determinar' }
const birthConditionLabel: Record<string, string> = { LIVE: 'Nacido vivo', STILLBORN: 'Mortinato' }

function DateTime({ value }: { value: string | null }) {
  if (!value) return '—'
  const date = new Date(value)
  return <time dateTime={value}>{Number.isNaN(date.getTime()) ? value : dateTime.format(date)}</time>
}

export function DuplicateReviews({ associationId }: { associationId?: string }) {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const membership = session.user?.memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === associationId)
  const permissions = Array.isArray(membership?.permissions) ? membership.permissions : []
  const canReview = (membership?.profile === 'ASSOCIATION_ADMIN' || membership?.profile === 'EVALUATOR_TECH') && permissions.includes('correction.resolve')
  return (
    <main id="posibles-duplicados" className={ui.page} tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div><h1>Posibles duplicados</h1><p>Revisión de partos con coincidencias de registro.</p></div>
      </header>
      <ReviewNavigation current="duplicates" />
      {!associationId || !membership ? <p>Selecciona una asociación para consultar sus revisiones.</p> :
        !canReview ? <p>Tu perfil no tiene permiso para revisar posibles duplicados de esta asociación.</p> :
        <AssociationDuplicateReviews key={`${session.user?.id}:${session.generation}:${associationId}`} associationId={associationId} />}
    </main>
  )
}

function AssociationDuplicateReviews({ associationId }: { associationId: string }) {
  const [status, setStatus] = useState<DuplicateStatus>('UNDER_REVIEW')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [selectedId, setSelectedId] = useState<string>()
  const [resolutionMessage, setResolutionMessage] = useState('')
  const details = useRef<HTMLElement>(null)
  const reviews = useResource<DuplicateReview[]>(duplicateReviewsPath(associationId, page, status), revision)
  const rows = reviews.result?.data.filter((item) => item.association_id === associationId)
  const selected = rows?.find((item) => item.id === selectedId)
  const refresh = () => setRevision((value) => value + 1)

  useEffect(() => {
    if (selected) details.current?.focus()
  }, [selected])

  return <>
    <div className={ui.tabs} role="group" aria-label="Estado de la revisión">
      {duplicateStatuses.map((filter) => (
        <button key={filter.value} type="button" aria-pressed={status === filter.value} onClick={() => {
          setStatus(filter.value)
          setPage(1)
          setSelectedId(undefined)
          setResolutionMessage('')
        }}>{filter.label}</button>
      ))}
    </div>
    {resolutionMessage && <p role="status">{resolutionMessage}</p>}
    <ResourceState {...reviews} retry={refresh} />
    {rows && <>
      <RanchTable label="Revisiones de posibles partos duplicados" columns={['Rancho', 'Madre', 'Primer registro', 'Registro en revisión', 'Estado', 'Acción']}
        rows={rows.map((item) => ({ id: item.id, cells: [
          <span key="ranch" className={styles.reference}>{item.ranch_name || item.ranch_id}</span>,
          <span key="mother" className={styles.reference}>{item.madre_id}</span>,
          <DateTime key="first" value={item.primer_envio.created_at} />,
          <DateTime key="second" value={item.captura.receipt.received_at} />,
          duplicateStatuses.find((filter) => filter.value === item.status)?.label,
          <button id={`duplicate-${item.id}`} key="action" type="button" className={ui.textAction} onClick={() => setSelectedId(item.id)}
            aria-expanded={selected?.id === item.id}>Comparar registros</button>,
        ] }))} />
      <Pager pagination={reviews.result?.meta.pagination} onPage={(next) => {
        setSelectedId(undefined)
        setPage(next)
      }} />
    </>}
    {selected && (
      <section ref={details} className={`${ui.panel} ${styles.review}`} aria-labelledby="duplicate-review-heading" tabIndex={-1}>
        <DuplicateComparison key={`${selected.id}:${selected.version}:${selected.primer_envio.version}`} review={selected}
          associationId={associationId}
          refresh={refresh} onResolved={(result) => {
            setSelectedId((current) => current === selected.id ? undefined : current)
            setResolutionMessage(duplicateResolutionMessage(result, selected))
            setPage(1)
            refresh()
          }} close={() => {
            document.getElementById(`duplicate-${selected.id}`)?.focus()
            setSelectedId(undefined)
          }} />
      </section>
    )}
  </>
}

function DuplicateComparison({ review, associationId, refresh, onResolved, close }: {
  review: DuplicateReview
  associationId: string
  refresh: () => void
  onResolved: (result: unknown) => void
  close: () => void
}) {
  const { user } = useSession()
  const ownCapture = review.captura.actor_id === user?.id
  return <>
    <h2 id="duplicate-review-heading">Comparación de partos</h2>
    <p className={styles.reference}>{review.ranch_name || review.ranch_id} · {review.coincidencia === 'PREGNANCY' ? 'Coincidencia por madre y gestación' : 'Coincidencia por madre y fecha del parto'}</p>
    <p>Referencia de la madre <span className={styles.reference}>{review.madre_id}</span></p>
    <div className={styles.comparison}>
      <Submission title={review.primer_envio.tipo === 'BIRTH' ? 'Primer parto registrado' : 'Primera captura'} submission={review.primer_envio}
        reference={review.primer_envio.id} version={review.primer_envio.version} receivedAt={review.primer_envio.created_at} />
      <Submission title="Captura comparada" submission={review.captura} reference={review.id} version={review.version} receivedAt={review.captura.receipt.received_at} />
    </div>
    {review.resolucion && (
      <div className={styles.resolution}>
        <h3>Resolución registrada</h3>
        <p>{duplicateDecisions.find((option) => option.value === review.resolucion?.decision)?.label} · <DateTime value={review.resolucion.resolved_at} /></p>
        <p>{review.resolucion.motivo}</p>
        <p>Referencia de quien resolvió <span className={styles.reference}>{review.resolucion.resolved_by}</span></p>
        <p>Versión del primer envío al resolver {review.resolucion.first_resource_version}</p>
        {review.status === 'ADMITTED_DISTINCT' && review.captura.revision_institucional && review.captura.status === 'UNDER_REVIEW' &&
          <p>La captura sigue pendiente de revisión institucional.</p>}
      </div>
    )}
    {review.status === 'UNDER_REVIEW' && (ownCapture ? <p>La revisión debe resolverla alguien distinto de quien registró la captura.</p> : <>
      {review.captura.revision_institucional && <p>Si los partos son distintos, la captura aún requerirá la revisión institucional.</p>}
      <ReviewResolutionForm path={duplicateResolutionPath(associationId, review.ranch_id, review.id)} version={review.version} firstResourceVersion={review.primer_envio.version}
        decisions={duplicateDecisions} onResolved={onResolved} refresh={refresh} />
    </>)}
    <button type="button" className={ui.textAction} onClick={close}>Cerrar comparación</button>
  </>
}

function Submission({ title, submission, reference, version, receivedAt }: {
  title: string
  submission: BirthSubmission
  reference: string
  version: number
  receivedAt: string
}) {
  return (
    <section className={styles.submission}>
      <h3>{title}</h3>
      <dl className={styles.reference}>
        <div><dt>Referencia del envío</dt><dd>{reference}</dd></div>
        <div><dt>Versión actual</dt><dd>{version}</dd></div>
        <div><dt>Recibido</dt><dd><DateTime value={receivedAt} /></dd></div>
        <div><dt>Fecha del parto</dt><dd>{submission.fecha_efectiva || '—'}</dd></div>
        <div><dt>Hora del parto</dt><dd><DateTime value={submission.instante_efectivo} /></dd></div>
        {submission.gestacion_id && <div><dt>Referencia de gestación</dt><dd>{submission.gestacion_id}</dd></div>}
        {submission.actor_id && <div><dt>Referencia de quien capturó</dt><dd>{submission.actor_id}</dd></div>}
        {submission.responsable_id && <div><dt>Referencia de responsable</dt><dd>{submission.responsable_id}</dd></div>}
        {submission.parto_id && <div><dt>Referencia del parto admitido</dt><dd>{submission.parto_id}</dd></div>}
      </dl>
      <RanchTable label={`Crías de ${title.toLowerCase()}`} columns={['Folio', 'Sexo', 'Condición al nacer', 'Raza', 'Color', 'Peso al nacer (kg)']}
        rows={submission.crias.map((child) => ({ id: child.client_ref, cells: [
          child.folio || 'Sin folio', sexLabel[child.sexo] ?? child.sexo, birthConditionLabel[child.condicion_nacimiento] ?? child.condicion_nacimiento,
          child.raza_codigo || '—', child.color_codigo || '—', child.peso_nacimiento_kg ?? '—',
        ] }))} />
      <h4>Evidencia</h4>
      {submission.evidence_ids.length ? <ul className={styles.evidence}>
        {submission.evidence_ids.map((id, index) => <li key={id}><ReviewEvidenceLink id={id} position={index + 1} /></li>)}
      </ul> : <p>Sin evidencia registrada.</p>}
    </section>
  )
}
