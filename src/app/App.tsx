import { useEffect, useState } from 'react'
import { Sidebar } from '../components/Sidebar/Sidebar'
import { Access } from '../pages/Access/Access'
import { Account } from '../pages/Account/Account'
import { RanchesPage } from '../pages/Connected/RanchesPage'
import { ImportWorkspace } from '../pages/Connected/ImportWorkspace'
import { HistoricalSyncWorkspace } from '../pages/Connected/HistoricalSyncWorkspace'
import { OwnAffiliations } from '../pages/Connected/OwnAffiliations'
import { OwnRanchWorkspace } from '../pages/Connected/OwnRanchWorkspace'
import { NutritionWorkspace } from '../pages/Connected/NutritionWorkspace'
import { ConnectedAffiliatedRanches } from '../pages/AffiliatedRanches/ConnectedAffiliatedRanches'
import { useSession, useSessionLifecycle } from '../api/useSession'
import { apiSession } from '../api/browserSession'
import { ConnectedAffiliations } from '../pages/AffiliationApplications/ConnectedAffiliations'
import { DuplicateReviews } from '../pages/DuplicateReviews/DuplicateReviews'
import { ConnectedInstitutionalArchive } from '../pages/InstitutionalArchive/ConnectedInstitutionalArchive'
import { InstitutionalData } from '../pages/InstitutionalData/InstitutionalData'
import { ConnectedInstitutionalHistory } from '../pages/InstitutionalHistory/ConnectedInstitutionalHistory'
import { ConnectedRequests } from '../pages/Requests/ConnectedRequests'
import { ConnectedCorrections } from '../pages/Requests/ConnectedCorrections'
import { ConnectedBirthReviews } from '../pages/Requests/ConnectedBirthReviews'
import { associationSelection } from '../features/association/activeAssociation'
import { ConnectedSummary } from '../pages/Summary/ConnectedSummary'
import { ProducerHome } from '../pages/Summary/ProducerHome'
import { Summary } from '../pages/Summary/Summary'
import { ConnectedTeam } from '../pages/Team/ConnectedTeam'
import type { SummaryData } from '../features/association/types'
import type { Membership } from '../api/types'
import { accessRoutes, accountRoutes, dataRoutes } from './routes'
import { portalWorkspace, routeWorkspace } from './workspace'
import type { Workspace } from './workspace'
import styles from './App.module.css'

function requestRoute(hash: string) {
  return /^#solicitudes\/(?:([^/]+)\/)?([^/]+)$/.exec(hash)
}

function archiveRoute(hash: string) {
  return /^#ranchos-afiliados\/archivo\/([^/]+)\/([^/]+)$/.exec(hash)
}

function ProtectedPortal({ hash, memberships, name, summaryByPeriod }: {
  hash: string
  memberships: readonly Membership[]
  name?: string
  summaryByPeriod?: Readonly<Record<string, SummaryData>>
}) {
  const [selectedAssociation, setSelectedAssociation] = useState(() => requestRoute(hash)?.[1] ?? archiveRoute(hash)?.[1])
  const [preferredWorkspace, setPreferredWorkspace] = useState<Workspace>()
  const { choices: associations, active: defaultAssociation } = associationSelection(memberships, selectedAssociation)
  const ranchMemberships = memberships.filter((membership) => membership.scope_type === 'RANCH')
  const workspace = portalWorkspace(hash, preferredWorkspace, ranchMemberships.length > 0, associations.length > 0)
  const [routePath, routeQuery] = hash.split('?')
  const query = new URLSearchParams(routeQuery)
  const duplicatesOpen = hash === '#solicitudes/duplicados'
  const correctionsOpen = hash === '#solicitudes/correcciones'
  const birthsOpen = hash === '#solicitudes/partos'
  const syncOpen = hash === '#solicitudes/sincronizacion'
  const detailOpen = hash.startsWith('#solicitudes/') && !duplicatesOpen && !correctionsOpen && !birthsOpen && !syncOpen
  const detail = detailOpen ? requestRoute(hash) : null
  const archiveDetail = archiveRoute(hash)
  const linkedAssociation = detail?.[1] ?? archiveDetail?.[1]
  const association = linkedAssociation === undefined ? defaultAssociation : associations.find(({ id }) => id === linkedAssociation)
  const requestId = detailOpen ? detail?.[2] ?? 'no-disponible' : undefined
  const listOpen = hash === '#solicitudes'
  const inRequests = detailOpen || listOpen || duplicatesOpen || correctionsOpen || birthsOpen || syncOpen
  const ranchesOpen = hash === '#ranchos-afiliados'
  const ownRanchesOpen = routePath === '#ranchos-propios'
  const archiveOpen = hash === '#ranchos-afiliados/archivo' || Boolean(archiveDetail)
  const applicationsOpen = hash === '#afiliaciones'
  const withdrawalsOpen = hash === '#afiliaciones/bajas'
  const ownAffiliationsOpen = hash === '#afiliaciones/propias'
  const inAffiliations = applicationsOpen || withdrawalsOpen
  const teamInvitationsOpen = hash === '#equipo/invitaciones'
  const teamOpen = teamInvitationsOpen || hash === '#equipo'
  const historyOpen = hash === '#historial'
  const accessView = accessRoutes[hash as keyof typeof accessRoutes]
  const accountRoute = accountRoutes[hash as keyof typeof accountRoutes]
  const dataRoute = dataRoutes[routePath as keyof typeof dataRoutes]
  const inventoryRanch = query.get('rancho') || undefined
  const createRanch = ownRanchesOpen && query.get('registro') === '1'
  const institutionalPage = workspace === 'association' && !accessView && !accountRoute &&
    (!dataRoute || ['indicators', 'exports'].includes(dataRoute.view))
  const contentId = accessView ? 'acceso' : accountRoute ? 'cuenta' : dataRoute ? 'datos' : detailOpen ? 'solicitud-detalle' :
    listOpen ? 'solicitudes-lista' : correctionsOpen ? 'solicitudes-correcciones' : birthsOpen ? 'solicitudes-partos' :
      syncOpen ? 'revision-sincronizacion' : duplicatesOpen ? 'posibles-duplicados' : ownRanchesOpen ? 'ranchos-propios' :
      archiveOpen ? 'archivo-institucional' : ranchesOpen ? 'ranchos-afiliados' :
      applicationsOpen ? 'afiliaciones-incorporaciones' : withdrawalsOpen ? 'afiliaciones-bajas' : ownAffiliationsOpen ? 'afiliaciones-propias' :
        teamOpen ? 'equipo' : historyOpen ? 'historial' : 'resumen'
  const activeSection = accountRoute ? 'account' : dataRoute?.view === 'inventory' ? 'inventory' : dataRoute ? 'data' :
    syncOpen ? 'sync' : inRequests ? 'requests' :
    ranchesOpen || archiveOpen || ownRanchesOpen ? 'ranches' : inAffiliations || ownAffiliationsOpen ? 'affiliations' :
      teamOpen ? 'team' : historyOpen ? 'history' : 'summary'
  const associationMembership = memberships.find((membership) => membership.scope_type === 'ASSOCIATION' && membership.scope_id === association?.id)

  useEffect(() => {
    const followRequestLink = () => {
      const next = window.location.hash
      const route = routeWorkspace(next)
      if (route) setPreferredWorkspace(route)
      const scope = requestRoute(next)?.[1] ?? archiveRoute(next)?.[1]
      if (scope && memberships.some((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === scope)) {
        setSelectedAssociation(scope)
      }
    }
    window.addEventListener('hashchange', followRequestLink)
    return () => window.removeEventListener('hashchange', followRequestLink)
  }, [memberships])

  useEffect(() => {
    if (!hash) return
    const target = document.getElementById(hash === '#actividad' ? 'actividad' : contentId)
    target?.focus({ preventScroll: true })
    if (hash === '#actividad') target?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [hash, contentId])

  return (
    <div className={styles.portal}>
      <a className={styles.skipLink} href={`#${contentId}`} onClick={(event) => {
        event.preventDefault()
        const target = document.getElementById(contentId)
        target?.focus({ preventScroll: true })
        target?.scrollIntoView()
      }}>Ir al contenido</a>
      {accessView ? <Access view={accessView} /> : <Sidebar active={activeSection} workspace={workspace} name={name}
        associationMembership={associationMembership} ranchMemberships={ranchMemberships} />}
      <div className={styles.content}>
      {!accessView && <header className={styles.workspaceBar}>
        {associations.length > 0 ? <nav className={styles.workspaceSwitch} aria-label="Espacio de trabajo">
          <a href="#mi-rancho" aria-current={workspace === 'producer' ? 'true' : undefined}>Mi rancho</a>
          <a href="#resumen" aria-current={workspace === 'association' ? 'true' : undefined}>Asociación</a>
        </nav> : <span className={styles.workspaceName}>Mi rancho</span>}
        {institutionalPage && association && <div className={styles.associationContext}>
          {associations.length > 1 ? <label>Asociación activa
            <select value={association.id} onChange={(event) => {
              setSelectedAssociation(event.target.value)
              if (detailOpen) window.location.hash = '#solicitudes'
              if (archiveDetail) window.location.hash = '#ranchos-afiliados/archivo'
            }}>
              {associations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label> : <p>{association.name}</p>}
        </div>}
      </header>}
      {contentId === 'resumen' && (summaryByPeriod ? <Summary dataByPeriod={summaryByPeriod} /> :
        workspace === 'producer' ? <ProducerHome name={name} ranches={ranchMemberships} /> :
          <ConnectedSummary key={association?.id} associationId={association?.id} name={association?.name} />)}
      {(listOpen || detailOpen) && <ConnectedRequests key={association?.id} associationId={association?.id}
        requestId={requestId} />}
      {correctionsOpen && <ConnectedCorrections key={association?.id} associationId={association?.id} />}
      {birthsOpen && <ConnectedBirthReviews key={association?.id} associationId={association?.id} />}
      {syncOpen && <HistoricalSyncWorkspace />}
      {ranchesOpen && <ConnectedAffiliatedRanches key={association?.id} associationId={association?.id} />}
      {ownRanchesOpen && <OwnRanchWorkspace key={String(createRanch)} startRegistration={createRanch} />}
      {archiveOpen && <ConnectedInstitutionalArchive key={`${association?.id}:${archiveDetail?.[2] ?? ''}`}
        associationId={association?.id} initialArchiveId={archiveDetail?.[2]} />}
      {inAffiliations && <ConnectedAffiliations key={association?.id} associationId={association?.id} showWithdrawals={withdrawalsOpen} />}
      {ownAffiliationsOpen && <OwnAffiliations />}
      {teamOpen && <ConnectedTeam key={association?.id} associationId={association?.id} showInvitations={teamInvitationsOpen} />}
      {historyOpen && <ConnectedInstitutionalHistory key={association?.id} associationId={association?.id} />}
      {duplicatesOpen && <DuplicateReviews key={association?.id} associationId={association?.id} />}
      {accountRoute && <Account view={accountRoute.view} />}
      {dataRoute && (dataRoute.view === 'inventory' ? <RanchesPage key={inventoryRanch} initialRanchId={inventoryRanch} /> : dataRoute.view === 'imports' ? <ImportWorkspace /> :
        dataRoute.view === 'nutrition' ? <NutritionWorkspace /> :
        <InstitutionalData key={`${association?.id}:${workspace}`} associationId={association?.id} view={dataRoute.view}
          preferredScope={workspace === 'producer' ? 'owned' : 'association'} />)}
      </div>
    </div>
  )
}

function App({ summaryByPeriod }: { summaryByPeriod?: Readonly<Record<string, SummaryData>> }) {
  useSessionLifecycle()
  const session = useSession()
  const [hash, setHash] = useState(() => window.location.hash)
  const [protectedHash, setProtectedHash] = useState(hash)
  useEffect(() => {
    const change = () => { const next = window.location.hash; setHash(next); if (apiSession.getSnapshot().phase === 'authenticated' && !accessRoutes[next as keyof typeof accessRoutes]) setProtectedHash(next) }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const accessView = accessRoutes[hash as keyof typeof accessRoutes]
  if (session.phase === 'loading') return <main className={styles.loading} role="status">Comprobando sesión…</main>
  if (session.phase === 'guest') return <Access key={accessView || 'login'} view={accessView === 'verify' || accessView === 'reauth' ? 'login' : accessView || 'login'} />
  if (session.phase === 'unverified') return <Access view="verify" />
  const blocked = session.phase === 'locked'
  return <>
    {(blocked || accessView) && <Access key={blocked && accessView !== 'login' ? 'locked' : accessView} view={blocked ? accessView === 'login' ? 'login' : 'reauth' : accessView || 'login'} />}
    <div className={styles.protected} hidden={blocked || Boolean(accessView)} inert={blocked || Boolean(accessView)} key={session.user?.id}>
      <ProtectedPortal hash={blocked || accessView ? protectedHash : hash} memberships={session.user?.memberships ?? []} name={session.user?.nombre}
        summaryByPeriod={summaryByPeriod} />
    </div>
  </>
}
export default App
