import { useState } from 'react'
import { useSession } from '../../api/useSession'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { requestHref } from '../../features/association/requests'
import { ResourceState } from '../Connected/ResourceState'
import { archiveHref } from '../InstitutionalArchive/archive'
import { requestDate, statuses } from '../Requests/affiliationRequests'
import type { RequestStatus } from '../Requests/affiliationRequests'
import { AffiliationPages } from './AffiliationPages'
import { useAffiliationCases } from './affiliationCases'

export function ConnectedAffiliations({ associationId, showWithdrawals }: { associationId?: string; showWithdrawals: boolean }) {
  const { phase, user, generation } = useSession()
  if (phase !== 'authenticated') return null
  const permissions = user?.memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === associationId)?.permissions
  const grants = Array.isArray(permissions) ? permissions : []
  const title = showWithdrawals ? 'Solicitudes de baja' : 'Solicitudes de incorporación'

  return <main id={showWithdrawals ? 'afiliaciones-bajas' : 'afiliaciones-incorporaciones'} className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>{title}</h1></div></header>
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
  const cases = useAffiliationCases(associationId, showWithdrawals ? 'WITHDRAWAL' : 'AFFILIATION', query.page, query.status, revision)
  const hasOtherPages = cases.pagination?.has_next || cases.pagination?.has_previous

  return <>
    <div className={ui.tabs} role="group" aria-label="Estado del trámite">
      {statuses.map(({ value, label }) => <button type="button" key={value} aria-pressed={query.status === value}
        onClick={() => setQuery({ status: value, page: 1 })}>{label}</button>)}
    </div>
    <ResourceState loading={cases.loading} error={cases.error} retry={() => {
      setQuery((current) => ({ ...current, page: 1 }))
      setRevision((current) => current + 1)
    }} />
    {cases.rows && <>
      {!cases.rows.length && hasOtherPages ? <p>No hay trámites de este tipo en esta página.</p> :
        <RanchTable label={title} columns={['Rancho', 'Fecha de solicitud', 'Solicitante', 'Estado', 'Acción']} rows={cases.rows.map((item) => ({
        id: item.id,
        cells: [item.ranch_name || 'Nombre no disponible', <time key="requested" dateTime={item.requested_at}>{requestDate(item.requested_at)}</time>,
          item.requested_by?.nombre || '—', statuses.find(({ value }) => value === item.status)?.singular ?? '—',
          <div key="actions">
            <a href={requestHref(item.id, associationId)}>Ver trámite</a>
            {showWithdrawals && canReadArchive && item.status === 'APPROVED' && <><br /><a href={archiveHref(associationId, item.resource_id)}>Ver expediente histórico</a></>}
          </div>],
      }))} />}
      <AffiliationPages pagination={cases.pagination} onPage={(page) => setQuery((current) => ({ ...current, page }))} />
    </>}
  </>
}
