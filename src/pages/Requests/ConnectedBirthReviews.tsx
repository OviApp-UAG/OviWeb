import { useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { ReviewNavigation } from '../Connected/ReviewNavigation'
import { ReviewResolutionForm } from '../Connected/ReviewResolutionForm'
import { ReviewEvidenceLink } from '../Connected/ReviewEvidenceLink'
import { Pager, ResourceState } from '../Connected/ResourceState'
import type { BirthSubmission } from '../DuplicateReviews/duplicateData'
import { requestDate } from './affiliationRequests'

type BirthReview = { id: string; version: number; ranch_id: string; association_id: string; ranch_name: string;
  madre_id: string; created_at: string; captura: BirthSubmission }

const decisions = [{ value: 'APPROVE', label: 'Aprobar captura' }, { value: 'REJECT', label: 'Rechazar captura' }] as const

export function ConnectedBirthReviews({ associationId }: { associationId?: string }) {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const allowed = session.user?.memberships.some((item) => item.scope_id === associationId && item.scope_type === 'ASSOCIATION' &&
    ['ASSOCIATION_ADMIN', 'EVALUATOR_TECH'].includes(item.profile) && Array.isArray(item.permissions) && item.permissions.includes('correction.resolve'))
  return <main id="solicitudes-partos" className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Capturas de parto</h1><p>Capturas pendientes de revisión institucional.</p></div></header>
    <ReviewNavigation current="births" />
    {associationId && allowed ? <BirthInbox key={`${session.generation}:${associationId}`} associationId={associationId} userId={session.user?.id} /> :
      <p>Selecciona una asociación en la que tengas permiso de revisión.</p>}
  </main>
}

function BirthInbox({ associationId, userId }: { associationId: string; userId?: string }) {
  const [query, setQuery] = useState({ page: 1, revision: 0 })
  const [selectedId, setSelectedId] = useState('')
  const [saved, setSaved] = useState(false)
  const base = `/associations/${encodeURIComponent(associationId)}`
  const data = useResource<BirthReview[]>(`${base}/birth-reviews/?page=${query.page}&page_size=25`, query.revision)
  const rows = data.result?.data.filter((row) => row.association_id === associationId)
  const selected = rows?.find(({ id }) => id === selectedId)
  const refresh = () => setQuery(({ revision }) => ({ page: 1, revision: revision + 1 }))
  return <>
    {saved && <p role="status">Se registró la resolución de la captura.</p>}
    <ResourceState {...data} retry={refresh} />
    {rows && <><RanchTable label="Capturas pendientes" columns={['Rancho', 'Madre', 'Fecha del parto', 'Recibida', 'Acción']}
      rows={rows.map((row) => ({ id: row.id, cells: [row.ranch_name, row.madre_id, row.captura.fecha_efectiva ?? '—',
        requestDate(row.created_at), <button type="button" key="see" className={ui.textAction} onClick={() => {
          setSaved(false); setSelectedId(row.id)
        }}>Revisar captura</button>] }))} />
      <Pager pagination={data.result?.meta.pagination} onPage={(page) => { setSelectedId(''); setQuery({ ...query, page }) }} />
    </>}
    {selected && <section className={ui.panel} aria-labelledby="birth-review-heading" key={`${selected.id}:${selected.version}`}>
      <h2 id="birth-review-heading">Captura de {selected.ranch_name}</h2>
      <p>Referencia {selected.id} · Versión {selected.version}</p>
      <p>Responsable {selected.captura.responsable_id ?? '—'} · Gestación {selected.captura.gestacion_id ?? '—'}</p>
      <RanchTable label="Crías registradas en la captura" columns={['Folio', 'Sexo', 'Condición', 'Raza', 'Color', 'Peso (kg)']}
        rows={selected.captura.crias.map((item) => ({ id: item.client_ref, cells: [item.folio ?? '—', item.sexo, item.condicion_nacimiento,
          item.raza_codigo ?? '—', item.color_codigo ?? '—', item.peso_nacimiento_kg ?? '—'] }))} />
      {selected.captura.evidence_ids.length > 0 && <ul>{selected.captura.evidence_ids.map((id, index) =>
        <li key={id}><ReviewEvidenceLink id={id} position={index + 1} /></li>)}</ul>}
      {selected.captura.actor_id === userId ? <p>La decisión corresponde a una persona distinta de quien hizo la captura.</p> :
        <ReviewResolutionForm path={`${base}/ranches/${encodeURIComponent(selected.ranch_id)}/birth-reviews/${encodeURIComponent(selected.id)}/resolve/`}
          version={selected.version} decisions={decisions} refresh={refresh} onResolved={() => {
            setSelectedId(''); setSaved(true); refresh()
          }} />}
      <button type="button" className={ui.textAction} onClick={() => setSelectedId('')}>Cerrar captura</button>
    </section>}
  </>
}
