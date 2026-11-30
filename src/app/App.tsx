import { useEffect, useState } from 'react'
import { Sidebar } from '../components/Sidebar/Sidebar'
import { Access } from '../pages/Access/Access'
import { Account } from '../pages/Account/Account'
import { RanchesPage } from '../pages/Connected/RanchesPage'
import { useSession, useSessionLifecycle } from '../api/useSession'
import { apiSession } from '../api/browserSession'
import { AffiliationApplications } from '../pages/AffiliationApplications/AffiliationApplications'
import { AffiliationWithdrawals } from '../pages/AffiliationWithdrawals/AffiliationWithdrawals'
import { DuplicateReviews } from '../pages/DuplicateReviews/DuplicateReviews'
import { InstitutionalArchive } from '../pages/InstitutionalArchive/InstitutionalArchive'
import { InstitutionalData } from '../pages/InstitutionalData/InstitutionalData'
import { InstitutionalHistory } from '../pages/InstitutionalHistory/InstitutionalHistory'
import { RequestDetail } from '../pages/RequestDetail/RequestDetail'
import { RequestsPage } from '../pages/Requests/RequestsPage'
import { getSummaryPeriod } from '../features/association/period'
import { Summary } from '../pages/Summary/Summary'
import { Team } from '../pages/Team/Team'
import type { SummaryData } from '../features/association/types'
import { accessRoutes, accountRoutes, dataRoutes } from './routes'
import styles from './App.module.css'

function ProtectedPortal({ hash, summaryByPeriod }: { hash: string } & { summaryByPeriod?: Readonly<Record<string, SummaryData>> }) {
  const [period] = useState(getSummaryPeriod)
  const duplicatesOpen = hash === '#solicitudes/duplicados'
  const detailOpen = hash.startsWith('#solicitudes/') && !duplicatesOpen
  const listOpen = hash === '#solicitudes'
  const inRequests = detailOpen || listOpen || duplicatesOpen
  const ranchesOpen = hash === '#ranchos-afiliados'
  const archiveOpen = hash === '#ranchos-afiliados/archivo'
  const applicationsOpen = hash === '#afiliaciones'
  const withdrawalsOpen = hash === '#afiliaciones/bajas'
  const inAffiliations = applicationsOpen || withdrawalsOpen
  const teamInvitationsOpen = hash === '#equipo/invitaciones'
  const teamOpen = teamInvitationsOpen || hash === '#equipo'
  const historyOpen = hash === '#historial'
  const accessView = accessRoutes[hash as keyof typeof accessRoutes]
  const accountRoute = accountRoutes[hash as keyof typeof accountRoutes]
  const dataRoute = dataRoutes[hash as keyof typeof dataRoutes]
  const contentId = accessView ? 'acceso' : accountRoute ? 'cuenta' : dataRoute ? 'datos' : detailOpen ? 'solicitud-detalle' :
    listOpen ? 'solicitudes-lista' : duplicatesOpen ? 'posibles-duplicados' : archiveOpen ? 'archivo-institucional' : ranchesOpen ? 'ranchos-afiliados' :
      applicationsOpen ? 'afiliaciones-incorporaciones' : withdrawalsOpen ? 'afiliaciones-bajas' :
        teamOpen ? 'equipo' : historyOpen ? 'historial' : 'resumen'
  const activeSection = accountRoute ? 'account' : dataRoute ? 'data' : inRequests ? 'requests' :
    ranchesOpen || archiveOpen ? 'ranches' : inAffiliations ? 'affiliations' : teamOpen ? 'team' : historyOpen ? 'history' : 'summary'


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
      {accessView ? <Access view={accessView} /> : <Sidebar active={activeSection} />}
      <div className={styles.content}>
      {!ranchesOpen && !accountRoute && dataRoute?.view !== 'inventory' && <p className={styles.availability} role="status">Esta sección todavía no está conectada a un servicio disponible. Puedes consultar tus ranchos, inventario y cuenta.</p>}
      <div className={styles.portalView} hidden={contentId !== 'resumen'}>
        <Summary dataByPeriod={summaryByPeriod} />
      </div>
      <div className={styles.portalView} hidden={!listOpen}>
        <RequestsPage requests={[]} initialPeriod={period} />
      </div>
      {ranchesOpen && <RanchesPage />}
      {archiveOpen && <InstitutionalArchive />}
      {applicationsOpen && <AffiliationApplications cases={[]} decisions={{}} />}
      {withdrawalsOpen && <AffiliationWithdrawals cases={[]} decisions={{}} />}
      {teamOpen && <Team ranches={[]} members={[]} invitations={[]} showInvitations={teamInvitationsOpen} />}
      <div className={styles.portalView} hidden={!historyOpen}>
        <InstitutionalHistory movements={[]} initialPeriod={period} />
      </div>
      {detailOpen && <RequestDetail />}
      {duplicatesOpen && <DuplicateReviews />}
      {accountRoute && <Account view={accountRoute.view} />}
      {dataRoute && (dataRoute.view === 'inventory' ? <RanchesPage inventory /> : <InstitutionalData view={dataRoute.view} />)}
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
      <ProtectedPortal hash={blocked || accessView ? protectedHash : hash} summaryByPeriod={summaryByPeriod} />
    </div>
  </>
}
export default App
