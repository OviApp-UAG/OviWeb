import { useEffect, useRef, useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { ReviewNavigation } from '../Connected/ReviewNavigation'
import { ReviewResolutionForm } from '../Connected/ReviewResolutionForm'
import { ReviewEvidenceNotice } from '../Connected/ReviewEvidenceNotice'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { useAnimalCatalog } from '../Connected/useAnimalCatalog'
import type { BirthSubmission } from '../DuplicateReviews/duplicateData'
import { birthConditionLabel, sexLabel } from '../DuplicateReviews/duplicateData'
import { confirmedResolutionReceipt, ranchDate, requestDate } from './affiliationRequests'
import detailStyles from '../RequestDetail/RequestDetail.module.css'

type BirthReview = { id: string; version: number; ranch_id: string; association_id: string; ranch_name: string;
  madre_folio?: string | null; created_at: string; captura: BirthSubmission }

const decisions = [{ value: 'APPROVE', label: 'Aprobar captura' }, { value: 'REJECT', label: 'Rechazar captura' }] as const

export function ConnectedBirthReviews({ associationId }: { associationId?: string }) {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const allowed = session.user?.memberships.some((item) => item.scope_id === associationId && item.scope_type === 'ASSOCIATION' &&
    ['ASSOCIATION_ADMIN', 'EVALUATOR_TECH'].includes(item.profile) && Array.isArray(item.permissions) && item.permissions.includes('correction.resolve'))
  return <main id="solicitudes-partos" className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Partos por revisar</h1><p>Consulta la captura y sus archivos antes de decidir si se registra el parto.</p></div></header>
    <ReviewNavigation current="births" associationId={associationId} />
    {associationId && allowed ? <BirthInbox key={`${session.generation}:${associationId}`} associationId={associationId} userId={session.user?.id} /> :
      <p>Selecciona una asociación en la que tengas permiso de revisión.</p>}
  </main>
}

function BirthInbox({ associationId, userId }: { associationId: string; userId?: string }) {
  const [query, setQuery] = useState({ page: 1, revision: 0 })
  const [selectedId, setSelectedId] = useState('')
  const [saved, setSaved] = useState(false)
  const details = useRef<HTMLElement>(null)
  const base = `/associations/${encodeURIComponent(associationId)}`
  const data = useResource<BirthReview[]>(`${base}/birth-reviews/?page=${query.page}&page_size=25`, query.revision)
  const rows = data.result?.data.filter((row) => row.association_id === associationId)
  const selected = rows?.find(({ id }) => id === selectedId)
  const catalog = useAnimalCatalog(Boolean(selected?.captura.crias.some((item) => item.raza_codigo || item.color_codigo)))
  const refresh = () => setQuery(({ revision }) => ({ page: 1, revision: revision + 1 }))
  useEffect(() => { if (selected) details.current?.focus() }, [selected])
  return <>
    {saved && <p role="status">Se registró la resolución de la captura.</p>}
    <ResourceState {...data} retry={refresh} />
    {rows && <><RanchTable label="Capturas pendientes" columns={['Rancho', 'Folio de la madre', 'Fecha del parto', 'Capturó', 'Acción']}
      rows={rows.map((row) => ({ id: row.id, cells: [row.ranch_name, row.madre_folio || 'Folio no disponible', ranchDate(row.captura.fecha_efectiva),
        row.captura.actor_name || 'Nombre no disponible', <button type="button" id={`birth-review-${row.id}`} key="see" className={ui.textAction}
          aria-expanded={selected?.id === row.id} onClick={() => {
          setSaved(false); setSelectedId(row.id)
        }}>Revisar captura</button>] }))} />
      <Pager pagination={data.result?.meta.pagination} onPage={(page) => { setSelectedId(''); setQuery({ ...query, page }) }} />
    </>}
    {selected && <section ref={details} tabIndex={-1} className={`${ui.panel} ${detailStyles.requestCard}`} aria-labelledby="birth-review-heading" key={`${selected.id}:${selected.version}`}>
      <h2 id="birth-review-heading">Captura de {selected.ranch_name}</h2>
      <dl className={detailStyles.requestOverview}>
        <div><dt>Folio de la madre</dt><dd>{selected.madre_folio || 'Folio no disponible'}</dd></div>
        <div><dt>Capturó</dt><dd>{selected.captura.actor_name || 'Nombre no disponible'}</dd></div>
        <div><dt>Fecha del parto</dt><dd>{selected.captura.instante_efectivo ? requestDate(selected.captura.instante_efectivo) : ranchDate(selected.captura.fecha_efectiva)}</dd></div>
        <div><dt>Fecha de recepción</dt><dd>{requestDate(selected.created_at)}</dd></div>
      </dl>
      <ResourceState {...catalog} />
      <RanchTable label="Crías registradas en la captura" columns={['Folio', 'Sexo', 'Condición', 'Raza', 'Color', 'Peso (kg)']}
        rows={selected.captura.crias.map((item) => ({ id: item.client_ref, cells: [item.folio || 'Sin folio', sexLabel[item.sexo] ?? '—', birthConditionLabel[item.condicion_nacimiento] ?? '—',
          catalog.label('BREED', item.raza_codigo), catalog.label('COLOR', item.color_codigo), item.peso_nacimiento_kg ?? '—'] }))} />
      <h3>Evidencia</h3>
      {selected.captura.evidence_ids.length ? <ul>{selected.captura.evidence_ids.map((id, index) =>
        <li key={id}><ReviewEvidenceNotice position={index + 1} /></li>)}</ul> : <p>Esta captura no tiene archivos adjuntos.</p>}
      {selected.captura.actor_id === userId ? <p>La decisión corresponde a una persona distinta de quien hizo la captura.</p> :
        selected.captura.evidence_ids.length > 0 ? <p>La captura permanece pendiente hasta que se pueda consultar su evidencia.</p> :
        <ReviewResolutionForm path={`${base}/ranches/${encodeURIComponent(selected.ranch_id)}/birth-reviews/${encodeURIComponent(selected.id)}/resolve/`}
          version={selected.version} decisions={decisions} refresh={refresh} confirms={({ data, meta }, operationId, decision) =>
            Boolean(data && typeof data === 'object' && 'id' in data && data.id === selected.id &&
              'version' in data && typeof data.version === 'number' && data.version > selected.version &&
              'decision' in data && data.decision === decision && 'status' in data &&
              data.status === (decision === 'APPROVE' ? 'CONFIRMED' : 'REJECTED') &&
              confirmedResolutionReceipt(meta, operationId, selected.id, data.version))} onResolved={() => {
            setSelectedId(''); setSaved(true); refresh()
          }} />}
      <button type="button" className={ui.textAction} onClick={() => {
        document.getElementById(`birth-review-${selected.id}`)?.focus()
        setSelectedId('')
      }}>Cerrar captura</button>
    </section>}
  </>
}
