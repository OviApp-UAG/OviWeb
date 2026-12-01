import { useEffect, useState } from 'react'
import { Sidebar } from '../components/Sidebar/Sidebar'
import { Access } from '../pages/Access/Access'
import { Account } from '../pages/Account/Account'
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
import { Summary } from '../pages/Summary/Summary'
import { ConnectedTeam } from '../pages/Team/ConnectedTeam'
import type { SummaryData } from '../features/association/types'
import type { Membership } from '../api/types'
import { accessRoutes, accountRoutes, dataRoutes, institutionalHash } from './routes'
import { hasGrant } from './workspace'
import ui from '../components/ui/ui.module.css'
import styles from './App.module.css'

function requestRoute(hash: string) {
  return /^#solicitudes\/(?:([^/]+)\/)?([^/]+)$/.exec(hash)
}

function archiveRoute(hash: string) {
  return /^#ranchos-afiliados\/archivo\/([^/]+)\/([^/]+)$/.exec(hash)
}

function ProtectedPortal({ hash: locationHash, memberships, summaryByPeriod }: {
  hash: string
  memberships: readonly Membership[]
  summaryByPeriod?: Readonly<Record<string, SummaryData>>
}) {
  const hash = institutionalHash(locationHash)
  const [selectedAssociation, setSelectedAssociation] = useState(() => requestRoute(hash)?.[1] ?? archiveRoute(hash)?.[1])
  const { choices: associations, active: defaultAssociation } = associationSelection(memberships, selectedAssociation)
  const duplicatesOpen = hash === '#solicitudes/duplicados'
  const correctionsOpen = hash === '#solicitudes/correcciones'
  const birthsOpen = hash === '#solicitudes/partos'
  const detail = !duplicatesOpen && !correctionsOpen && !birthsOpen ? requestRoute(hash) : null
  const detailOpen = Boolean(detail)
  const archiveDetail = archiveRoute(hash)
  const linkedAssociation = detail?.[1] ?? archiveDetail?.[1]
  const association = linkedAssociation === undefined ? defaultAssociation : associations.find(({ id }) => id === linkedAssociation)
  const requestId = detailOpen ? detail?.[2] ?? 'no-disponible' : undefined
  const listOpen = hash === '#solicitudes'
  const inRequests = detailOpen || listOpen || duplicatesOpen || correctionsOpen || birthsOpen
  const ranchesOpen = hash === '#ranchos-afiliados'
  const archiveOpen = hash === '#ranchos-afiliados/archivo' || Boolean(archiveDetail)
  const applicationsOpen = hash === '#afiliaciones'
  const withdrawalsOpen = hash === '#afiliaciones/bajas'
  const inAffiliations = applicationsOpen || withdrawalsOpen
  const teamInvitationsOpen = hash === '#equipo/invitaciones'
  const teamOpen = teamInvitationsOpen || hash === '#equipo'
  const historyOpen = hash === '#historial'
  const helpOpen = hash === '#ayuda'
  const accountRoute = accountRoutes[hash as keyof typeof accountRoutes]
  const dataRoute = dataRoutes[hash as keyof typeof dataRoutes]
  const associationMembership = memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === association?.id)
  const needsMembership = associations.length === 0 && !accountRoute && !helpOpen
  const summaryOpen = !hash || hash === '#resumen' || hash === '#actividad'
  const contentId = needsMembership ? 'resumen' : helpOpen ? 'ayuda' : accountRoute ? 'cuenta' : dataRoute ? 'datos' : detailOpen ? 'solicitud-detalle' :
    listOpen ? 'solicitudes-lista' : correctionsOpen ? 'solicitudes-correcciones' : birthsOpen ? 'solicitudes-partos' :
      duplicatesOpen ? 'posibles-duplicados' :
      archiveOpen ? 'archivo-institucional' : ranchesOpen ? 'ranchos-afiliados' :
      applicationsOpen ? 'afiliaciones-incorporaciones' : withdrawalsOpen ? 'afiliaciones-bajas' :
        teamOpen ? 'equipo' : historyOpen ? 'historial' : summaryOpen ? 'resumen' : 'seccion-no-disponible'
  const activeSection = accountRoute ? 'account' : dataRoute ? 'data' : inRequests ? 'requests' :
    ranchesOpen || archiveOpen ? 'ranches' : inAffiliations ? 'affiliations' :
      teamOpen ? 'team' : historyOpen ? 'history' : 'summary'


  useEffect(() => {
    const followRequestLink = () => {
      const path = institutionalHash(window.location.hash)
      const scope = requestRoute(path)?.[1] ?? archiveRoute(path)?.[1]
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
  }, [locationHash, hash, contentId])

  return (
    <div className={styles.portal}>
      <a className={styles.skipLink} href={`#${contentId}`} onClick={(event) => {
        event.preventDefault()
        const target = document.getElementById(contentId)
        target?.focus({ preventScroll: true })
        target?.scrollIntoView()
      }}>Ir al contenido</a>
      <Sidebar active={needsMembership ? 'summary' : activeSection} membership={associationMembership} />
      <div className={styles.content}>
      {!accountRoute && associations.length > 0 && (
        <div className={styles.associationContext}>
          {associations.length > 1
            ? <label>Asociación activa
                <select value={association?.id ?? ''} onChange={(event) => {
                  setSelectedAssociation(event.target.value)
                  if (detailOpen) window.location.hash = '#solicitudes'
                  if (archiveDetail) window.location.hash = '#ranchos-afiliados/archivo'
                }}>
                  {!association && <option value="" disabled>Selecciona una asociación</option>}
                  {associations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
            : association && <p>Asociación activa <strong>{association.name}</strong></p>}
        </div>
      )}
      {(summaryOpen || needsMembership) && (summaryByPeriod && !needsMembership ? <Summary dataByPeriod={summaryByPeriod} /> :
        <ConnectedSummary key={association?.id} associationId={association?.id} />)}
      {!needsMembership && <>
      {(listOpen || detailOpen) && <ConnectedRequests key={association?.id} associationId={association?.id}
        requestId={requestId} />}
      {correctionsOpen && <ConnectedCorrections key={association?.id} associationId={association?.id} />}
      {birthsOpen && <ConnectedBirthReviews key={association?.id} associationId={association?.id} />}
      {ranchesOpen && <ConnectedAffiliatedRanches key={association?.id} associationId={association?.id}
        canReadRanches={hasGrant(associationMembership, 'affiliation.read_shared')}
        canReadArchive={hasGrant(associationMembership, 'affiliation.read_frozen_archive')}
        canReadRequests={hasGrant(associationMembership, 'affiliation.resolve')} />}
      {archiveOpen && <ConnectedInstitutionalArchive key={`${association?.id}:${archiveDetail?.[2] ?? ''}`}
        associationId={association?.id} initialArchiveId={archiveDetail?.[2]} />}
      {inAffiliations && <ConnectedAffiliations key={association?.id} associationId={association?.id} showWithdrawals={withdrawalsOpen} />}
      {teamOpen && <ConnectedTeam key={association?.id} associationId={association?.id} showInvitations={teamInvitationsOpen} />}
      {historyOpen && <ConnectedInstitutionalHistory key={association?.id} associationId={association?.id} />}
      {duplicatesOpen && <DuplicateReviews key={association?.id} associationId={association?.id} />}
      {dataRoute && <InstitutionalData key={association?.id} associationId={association?.id} view={dataRoute.view} />}
      {contentId === 'seccion-no-disponible' && <main className={ui.page} id={contentId} tabIndex={-1}>
        <header className={ui.pageHeader}><h1>Sección no disponible en OviWeb</h1></header>
        <p>El portal está reservado al trabajo institucional de las asociaciones.</p>
        <a href="#resumen">Volver al resumen</a>
      </main>}
      </>}
      {accountRoute && <Account view={accountRoute.view} />}
      {helpOpen && <main className={ui.page} id="ayuda" tabIndex={-1}>
        <header className={ui.pageHeader}><div><h1>Ayuda</h1><p>Encuentra un trámite o revisa el acceso a tu cuenta.</p></div></header>
        <ul>
          {association && <li><a href="#resumen">Ver los trámites pendientes en Resumen</a></li>}
          <li><a href="#cuenta/invitaciones">Consultar invitaciones de asociaciones</a></li>
          <li><a href="#cuenta/seguridad">Actualizar la seguridad de mi cuenta</a></li>
        </ul>
      </main>}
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
    {(blocked || accessView) && <Access view={blocked && accessView !== 'login' && accessView !== 'mfa' ? 'reauth' : accessView || 'login'} />}
    <div className={styles.protected} hidden={blocked || Boolean(accessView)} inert={blocked || Boolean(accessView)} key={session.user?.id}>
      <ProtectedPortal hash={blocked || accessView ? protectedHash : hash} memberships={session.user?.memberships ?? []}
        summaryByPeriod={summaryByPeriod} />
    </div>
  </>
}
export default App
