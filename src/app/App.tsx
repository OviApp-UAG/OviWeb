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
import { ConnectedTeam } from '../pages/Team/ConnectedTeam'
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

function ProtectedPortal({ hash: locationHash, memberships }: {
  hash: string
  memberships: readonly Membership[]
}) {
  const hash = institutionalHash(locationHash)
  const [selectedAssociation, setSelectedAssociation] = useState(() => requestRoute(hash)?.[1] ?? archiveRoute(hash)?.[1])
  const duplicatesOpen = hash === '#solicitudes/duplicados'
  const correctionsOpen = hash === '#solicitudes/correcciones'
  const birthsOpen = hash === '#solicitudes/partos'
  const detail = !duplicatesOpen && !correctionsOpen && !birthsOpen ? requestRoute(hash) : null
  const detailOpen = Boolean(detail)
  const archiveDetail = archiveRoute(hash)
  const linkedAssociation = detail?.[1] ?? archiveDetail?.[1]
  const { choices: associations, active: association } = associationSelection(memberships, selectedAssociation, linkedAssociation)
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
  const needsMembership = associations.length === 0
  const accountRoute = Object.hasOwn(accountRoutes, hash) ? accountRoutes[hash as keyof typeof accountRoutes] :
    needsMembership ? accountRoutes['#cuenta/invitaciones'] : undefined
  const dataRoute = Object.hasOwn(dataRoutes, hash) ? dataRoutes[hash as keyof typeof dataRoutes] : undefined
  const associationMembership = memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === association?.id)
  const canOpenPortal = !accountRoute && Boolean(associationMembership)
  const summaryOpen = !hash || hash === '#resumen'
  const contentId = accountRoute ? 'cuenta' : !canOpenPortal ? 'seccion-no-disponible' : dataRoute ? 'datos' : detailOpen ? 'solicitud-detalle' :
    listOpen ? 'solicitudes-lista' : correctionsOpen ? 'solicitudes-correcciones' : birthsOpen ? 'solicitudes-partos' :
      duplicatesOpen ? 'posibles-duplicados' :
      archiveOpen ? 'archivo-institucional' : ranchesOpen ? 'ranchos-afiliados' :
      applicationsOpen ? 'afiliaciones-incorporaciones' : withdrawalsOpen ? 'afiliaciones-bajas' :
        teamOpen ? 'equipo' : historyOpen ? 'historial' : summaryOpen ? 'resumen' : 'seccion-no-disponible'
  const activeSection = accountRoute ? 'account' : dataRoute ? 'data' : inRequests ? 'requests' :
    ranchesOpen || archiveOpen ? 'ranches' : inAffiliations ? 'affiliations' :
      teamOpen ? 'team' : historyOpen ? 'history' : 'summary'

  useEffect(() => {
    if (needsMembership && !Object.hasOwn(accountRoutes, hash) && !Object.hasOwn(accessRoutes, hash) &&
      window.location.hash === locationHash) {
      window.location.replace('#cuenta/invitaciones')
    }
  }, [hash, locationHash, needsMembership])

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
    const target = document.getElementById(contentId)
    target?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [locationHash, hash, contentId])

  return (
    <div className={styles.portal}>
      <a className={styles.skipLink} href={`#${contentId}`} onClick={(event) => {
        event.preventDefault()
        const target = document.getElementById(contentId)
        target?.focus({ preventScroll: true })
        target?.scrollIntoView()
      }}>Ir al contenido</a>
      <Sidebar active={activeSection} membership={associationMembership} />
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
      {canOpenPortal && <>
      {summaryOpen && <ConnectedSummary key={association?.id} associationId={association?.id} />}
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
      </>}
      {contentId === 'seccion-no-disponible' && <main className={ui.page} id={contentId} tabIndex={-1}>
        <header className={ui.pageHeader}><h1>Sección no disponible en OviWeb</h1></header>
        <p>{linkedAssociation && !association ? 'Tu cuenta no tiene un vínculo vigente con la asociación de este enlace.' :
          'El portal está reservado al trabajo institucional de las asociaciones.'}</p>
        <a href="#resumen">Volver al resumen</a>
      </main>}
      {accountRoute && <Account view={accountRoute.view} />}
      </div>
    </div>
  )
}

function App() {
  useSessionLifecycle()
  const session = useSession()
  const [hash, setHash] = useState(() => window.location.hash)
  const [protectedHash, setProtectedHash] = useState(hash)
  useEffect(() => {
    const change = () => { const next = window.location.hash; setHash(next); if (apiSession.getSnapshot().phase === 'authenticated' && !accessRoutes[next as keyof typeof accessRoutes]) setProtectedHash(next) }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const accessView = Object.hasOwn(accessRoutes, hash) ? accessRoutes[hash as keyof typeof accessRoutes] : undefined
  if (session.phase === 'loading') return <main className={styles.loading} role="status">Comprobando sesión…</main>
  if (session.phase === 'mfa') return <Access view="mfa" />
  if (session.phase === 'guest') return <Access key={accessView || 'login'} view={accessView === 'verify' || accessView === 'reauth' ? 'login' : accessView || 'login'} />
  if (session.phase === 'unverified') return <Access view="verify" />
  const blocked = session.phase === 'locked'
  const lockedView = accessView === 'login' ? 'login' : 'reauth'
  return <>
    {(blocked || accessView) && <Access key={blocked ? lockedView : accessView} view={blocked ? lockedView : accessView || 'login'} />}
    <div className={styles.protected} hidden={blocked || Boolean(accessView)} inert={blocked || Boolean(accessView)} key={session.user?.id}>
      <ProtectedPortal hash={blocked || accessView ? protectedHash : hash} memberships={session.user?.memberships ?? []} />
    </div>
  </>
}
export default App
