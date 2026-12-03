import { useState } from 'react'
import { useSession } from '../../api/useSession'
import queueStyles from '../../components/AffiliationQueue/AffiliationQueue.module.css'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { requestHref } from '../../features/association/requests'
import { ResourceState } from '../Connected/ResourceState'
import { archiveHref } from '../InstitutionalArchive/archive'
import { requestDate, statuses } from '../Requests/affiliationRequests'
import type { AffiliationRequest, RequestStatus } from '../Requests/affiliationRequests'
import { AffiliationPages } from './AffiliationPages'
import { useAffiliationCases } from './affiliationCases'
import styles from './AffiliationApplications.module.css'

const sharedSections: Readonly<Record<string, string>> = {
  IDENTIFICATION: 'Identificación', INVENTORY: 'Inventario', BIRTHS: 'Partos',
  FILIATION: 'Filiación', PROCEDURES: 'Trámites', HEALTH: 'Sanidad', FINANCE: 'Finanzas',
}

export function ConnectedAffiliations({ associationId, showWithdrawals }: { associationId?: string; showWithdrawals: boolean }) {
  const { phase, user, generation } = useSession()
  if (phase !== 'authenticated') return null
  const permissions = user?.memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === associationId)?.permissions
  const grants = Array.isArray(permissions) ? permissions : []
  const title = showWithdrawals ? 'Solicitudes de baja' : 'Solicitudes de incorporación'

  return <main id={showWithdrawals ? 'afiliaciones-bajas' : 'afiliaciones-incorporaciones'} className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}>
      <div>
        <h1>{title}</h1>
        <p>{showWithdrawals ? 'Consulta las solicitudes de salida de la asociación.' : 'Revisa las solicitudes de afiliación a la asociación.'}</p>
      </div>
    </header>
    <nav className={ui.sectionNav} aria-label="Afiliaciones">
      <a href="#afiliaciones" aria-current={!showWithdrawals ? 'page' : undefined}>Incorporaciones</a>
      <a href="#afiliaciones/bajas" aria-current={showWithdrawals ? 'page' : undefined}>Bajas</a>
      <a href="#solicitudes">Volver a solicitudes</a>
    </nav>
    {associationId && grants.includes('affiliation.resolve') ? (
      <AffiliationInbox key={`${user?.id}:${generation}:${associationId}:${showWithdrawals}`} associationId={associationId}
        showWithdrawals={showWithdrawals} title={title}
        canReadArchive={grants.includes('affiliation.read_frozen_archive')} />
    ) : <p>{associationId ? 'Tu perfil no tiene permiso para consultar estos trámites.' : 'Selecciona una asociación para consultar sus afiliaciones.'}</p>}
  </main>
}

function AffiliationInbox({ associationId, showWithdrawals, title, canReadArchive }: {
  associationId: string; showWithdrawals: boolean; title: string; canReadArchive: boolean
}) {
  const [query, setQuery] = useState<{ status: RequestStatus; page: number }>({ status: 'PENDING', page: 1 })
  const [revision, setRevision] = useState(0)
  const [selectedId, setSelectedId] = useState<string>()
  const cases = useAffiliationCases(associationId, showWithdrawals ? 'WITHDRAWAL' : 'AFFILIATION', query.page, query.status, revision)
  const hasOtherPages = cases.pagination?.has_next || cases.pagination?.has_previous
  const selected = cases.rows?.find(({ id }) => id === selectedId) ?? cases.rows?.[0]

  return <>
    <div className={`${ui.tabs} ${styles.queueTabs}`} role="group" aria-label="Estado del trámite">
      {statuses.map(({ value, label }) => <button type="button" key={value} aria-pressed={query.status === value}
        onClick={() => setQuery({ status: value, page: 1 })}>{label}</button>)}
    </div>
    <ResourceState loading={cases.loading} error={cases.error} retry={() => {
      setQuery((current) => ({ ...current, page: 1 }))
      setRevision((current) => current + 1)
    }} />
    {cases.rows && <>
      <div className={styles.tableHeading}>
        <strong role="status">{cases.rows.length} {cases.rows.length === 1 ? 'trámite' : 'trámites'}{hasOtherPages ? ' en esta página' : ''}</strong>
        <span>Solo información institucional compartida</span>
      </div>
      {!cases.rows.length && hasOtherPages ? <p>No hay trámites de este tipo en esta página.</p> :
        <RanchTable label={title} columns={['Rancho', 'Solicitante', 'Fecha de solicitud', 'Estado', 'Acción']} rows={cases.rows.map((item) => ({
        id: item.id,
        cells: [
          <button key="ranch" type="button" className={ui.textAction} aria-pressed={selected?.id === item.id}
            aria-label={`Consultar datos de ${item.ranch_name || 'este rancho'}`} aria-controls="datos-de-afiliacion"
            onClick={() => setSelectedId(item.id)}>{item.ranch_name || 'Nombre no disponible'}</button>,
          item.requested_by?.nombre || '—',
          <time key="requested" dateTime={item.requested_at}>{requestDate(item.requested_at)}</time>,
          statuses.find(({ value }) => value === item.status)?.singular ?? '—',
          <div key="actions">
            <a className={item.status === 'PENDING' ? styles.reviewAction : undefined}
              href={requestHref(item.id, associationId)}>Ver trámite</a>
            {showWithdrawals && canReadArchive && item.status === 'APPROVED' && <><br /><a href={archiveHref(associationId, item.resource_id)}>Ver expediente histórico</a></>}
          </div>],
      }))} />}
      <AffiliationPages pagination={cases.pagination} onPage={(page) => setQuery((current) => ({ ...current, page }))} />
      {selected && <AffiliationPreview item={selected} />}
    </>}
  </>
}

function AffiliationPreview({ item }: { item: AffiliationRequest }) {
  const sections = item.proposed_changes.find(({ field }) => field === 'shared_sections')?.value
  const sectionNames = Array.isArray(sections) ? sections.flatMap((value) =>
    typeof value === 'string' && Object.hasOwn(sharedSections, value) ? [sharedSections[value]] : []) : []
  const terms = item.proposed_changes.find(({ field }) => field === 'terms_version')?.value
  const status = statuses.find(({ value }) => value === item.status)?.singular

  return <div className={queueStyles.details} id="datos-de-afiliacion">
    <div className={queueStyles.column}>
      <section className={`${ui.panel} ${styles.details}`}>
        <h2>Datos de la solicitud</h2>
        <dl className={styles.metadata}>
          <div><dt>Rancho</dt><dd>{item.ranch_name || 'Nombre no disponible'}</dd></div>
          <div><dt>Solicitante</dt><dd>{item.requested_by?.nombre || '—'}</dd></div>
          <div><dt>Fecha de solicitud</dt><dd><time dateTime={item.requested_at}>{requestDate(item.requested_at)}</time></dd></div>
          {status && <div><dt>Estado</dt><dd>{status}</dd></div>}
        </dl>
        {item.motivo && <><h3>Motivo</h3><p>{item.motivo}</p></>}
        {sectionNames.length > 0 && <>
          <h3>Información solicitada para compartir</h3>
          <ul>{sectionNames.map((name) => <li key={name}>{name}</li>)}</ul>
        </>}
        {item.kind === 'AFFILIATION' && typeof terms === 'string' && <p>Versión de las condiciones registradas: {terms}</p>}
      </section>
    </div>
    <div className={queueStyles.column}>
      <section className={`${ui.panel} ${queueStyles.card} ${styles.timeline}`}>
        <h2>Historial de atención</h2>
        <ol className={queueStyles.history}>
          <li>
            <time dateTime={item.requested_at}>{requestDate(item.requested_at)}</time>
            <p>{item.requested_by?.nombre ? `${item.requested_by.nombre} envió la solicitud.` : 'Solicitud recibida.'}</p>
          </li>
          {item.resolved_at && <li>
            <time dateTime={item.resolved_at}>{requestDate(item.resolved_at)}</time>
            <p>{item.resolved_by?.nombre ? `Resolución registrada por ${item.resolved_by.nombre}.` : 'Resolución registrada.'}</p>
            {item.resolution_reason && <p>{item.resolution_reason}</p>}
          </li>}
        </ol>
      </section>
    </div>
  </div>
}
