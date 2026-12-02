import { useEffect, useRef, useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { ReviewEvidenceNotice } from '../Connected/ReviewEvidenceNotice'
import { ReviewNavigation } from '../Connected/ReviewNavigation'
import { ReviewResolutionForm } from '../Connected/ReviewResolutionForm'
import { useAnimalCatalog } from '../Connected/useAnimalCatalog'
import { birthConditionLabel, birthDifferences, confirmsDuplicateResolution, duplicateDecisions, duplicateResolutionMessage, duplicateResolutionPath, duplicateReviewsPath, duplicateStatuses, sexLabel } from './duplicateData'
import type { BirthSubmission, DuplicateReview, DuplicateStatus } from './duplicateData'
import { ranchDate, requestDate } from '../Requests/affiliationRequests'
import styles from './DuplicateReviews.module.css'

function DateTime({ value }: { value: string | null }) {
  if (!value) return '—'
  return <time dateTime={value}>{requestDate(value)}</time>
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
        <div><h1>Posibles partos duplicados</h1><p>Compara las capturas para decidir si corresponden al mismo parto.</p></div>
      </header>
      <ReviewNavigation current="duplicates" associationId={associationId} />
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
  const [resolutionMessage, setResolutionMessage] = useState<string>()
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
      <RanchTable label="Revisiones de posibles partos duplicados" columns={['Rancho', 'Folio de la madre', 'Fecha del parto', 'Capturó', 'Estado', 'Acción']}
        rows={rows.map((item) => ({ id: item.id, cells: [
          item.ranch_name || 'Nombre no disponible',
          item.madre_folio || 'Folio no disponible',
          ranchDate(item.captura.fecha_efectiva),
          item.captura.actor_name || 'Nombre no disponible',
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
  const hasUnavailableEvidence = review.primer_envio.evidence_ids.length > 0 || review.captura.evidence_ids.length > 0
  const differences = birthDifferences(review.primer_envio, review.captura)
  const catalog = useAnimalCatalog([review.primer_envio, review.captura].some(({ crias }) =>
    crias.some((child) => child.raza_codigo || child.color_codigo)))
  return <>
    <div className={styles.reviewHeading}>
      <h2 id="duplicate-review-heading">Comparación de partos</h2>
      <button type="button" className={ui.textAction} onClick={close}>Cerrar comparación</button>
    </div>
    <p>{review.ranch_name || 'Rancho sin nombre disponible'} · {review.madre_folio ? `Madre con folio ${review.madre_folio}` : 'Folio de la madre no disponible'}</p>
    <p>{review.coincidencia === 'PREGNANCY' ? 'Ambas capturas corresponden a la misma madre y gestación.' : 'Ambas capturas coinciden por madre y fecha del parto.'}</p>
    <div className={styles.differences}>
      <h3>Diferencias entre las capturas</h3>
      {differences.length ? <ul>{differences.map((difference) => <li key={difference}>{difference}</li>)}</ul>
        : <p>No se encontraron diferencias en la fecha, la hora ni en los datos de las crías.</p>}
    </div>
    <ResourceState {...catalog} />
    <div className={styles.comparison}>
      <Submission title={review.primer_envio.tipo === 'BIRTH' ? 'Primer parto registrado' : 'Primera captura'} submission={review.primer_envio}
        receivedAt={review.primer_envio.created_at} catalogLabel={catalog.label} />
      <Submission title="Captura en revisión" submission={review.captura} receivedAt={review.captura.receipt.received_at}
        catalogLabel={catalog.label} />
    </div>
    {review.resolucion && (
      <div className={styles.resolution}>
        <h3>Resolución registrada</h3>
        <p>{duplicateDecisions.find((option) => option.value === review.resolucion?.decision)?.label} · <DateTime value={review.resolucion.resolved_at} /></p>
        <p>{review.resolucion.motivo}</p>
        {review.resolucion.resolved_by_name && <p>Resolución registrada por {review.resolucion.resolved_by_name}.</p>}
        {review.status === 'ADMITTED_DISTINCT' && review.captura.revision_institucional && review.captura.status === 'UNDER_REVIEW' &&
          <p>La captura sigue pendiente de revisión institucional.</p>}
      </div>
    )}
    {review.status === 'UNDER_REVIEW' && (ownCapture ? <p>La revisión debe resolverla alguien distinto de quien registró la captura.</p> :
      hasUnavailableEvidence ? <p>La revisión permanece pendiente hasta que se pueda consultar la evidencia de ambas capturas.</p> : <>
      {review.captura.revision_institucional && <p>Si los partos son distintos, la captura aún requerirá la revisión institucional.</p>}
      <ReviewResolutionForm path={duplicateResolutionPath(associationId, review.ranch_id, review.id)} version={review.version} firstResourceVersion={review.primer_envio.version}
        decisions={duplicateDecisions} confirms={({ data }, _operationId, decision) => confirmsDuplicateResolution(data, review, decision)}
        onResolved={onResolved} refresh={refresh} />
    </>)}
  </>
}

function Submission({ title, submission, receivedAt, catalogLabel }: {
  title: string
  submission: BirthSubmission
  receivedAt: string
  catalogLabel: ReturnType<typeof useAnimalCatalog>['label']
}) {
  return (
    <section className={styles.submission}>
      <h3>{title}</h3>
      <dl>
        <div><dt>Capturó</dt><dd>{submission.actor_name || 'Nombre no disponible'}</dd></div>
        {submission.responsible_name && submission.responsable_id !== submission.actor_id && <div><dt>Responsable</dt><dd>{submission.responsible_name}</dd></div>}
        <div><dt>Fecha del parto</dt><dd>{submission.instante_efectivo ? <DateTime value={submission.instante_efectivo} /> : ranchDate(submission.fecha_efectiva)}</dd></div>
        <div><dt>Recibido</dt><dd><DateTime value={receivedAt} /></dd></div>
        <div><dt>Crías registradas</dt><dd>{submission.crias.length}</dd></div>
      </dl>
      <RanchTable label={`Crías de ${title.toLowerCase()}`} columns={['Folio', 'Sexo', 'Condición al nacer', 'Raza', 'Color', 'Peso al nacer (kg)']}
        rows={submission.crias.map((child) => ({ id: child.client_ref, cells: [
          child.folio || 'Sin folio', sexLabel[child.sexo] ?? '—', birthConditionLabel[child.condicion_nacimiento] ?? '—',
          catalogLabel('BREED', child.raza_codigo), catalogLabel('COLOR', child.color_codigo), child.peso_nacimiento_kg ?? '—',
        ] }))} />
      <h4>Evidencia</h4>
      {submission.evidence_ids.length ? <ul className={styles.evidence}>
        {submission.evidence_ids.map((id, index) => <li key={id}><ReviewEvidenceNotice position={index + 1} /></li>)}
      </ul> : <p>Sin evidencia registrada.</p>}
    </section>
  )
}
