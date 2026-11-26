import { useEffect, useState } from 'react'
import { Sidebar } from '../components/Sidebar/Sidebar'
import { AffiliatedRanches } from '../pages/AffiliatedRanches/AffiliatedRanches'
import { AffiliationApplications } from '../pages/AffiliationApplications/AffiliationApplications'
import { AffiliationWithdrawals } from '../pages/AffiliationWithdrawals/AffiliationWithdrawals'
import { InstitutionalHistory } from '../pages/InstitutionalHistory/InstitutionalHistory'
import { RequestDetail } from '../pages/RequestDetail/RequestDetail'
import { RequestsPage } from '../pages/Requests/RequestsPage'
import { requestHref } from '../features/association/requests'
import { Summary } from '../pages/Summary/Summary'
import { Team } from '../pages/Team/Team'
import { applyAffiliationDecision, applyDemoAction, applyDemoInvitation, applyDemoMemberAccess, createDemo, getDemoWithdrawals, getInstitutionalHistory, getSharedAnimals, toSummaryData } from '../features/association/demo'
import { getRanchDirectory } from '../features/association/affiliations'
import type { AffiliationDecision } from '../features/association/affiliations'
import { getRequestReviewers } from '../features/association/team'
import type { InvitationAction } from '../features/association/team'
import type { SummaryData } from '../features/association/types'
import ui from '../components/ui/ui.module.css'
import styles from './App.module.css'

function App({ summaryByPeriod }: { summaryByPeriod?: Readonly<Record<string, SummaryData>> }) {
  const isDemo = summaryByPeriod === undefined
  const [demo, setDemo] = useState(() => createDemo())
  const [hash, setHash] = useState(() => window.location.hash)
  const detailOpen = isDemo && hash.startsWith('#solicitudes/')
  const listOpen = isDemo && hash === '#solicitudes'
  const inRequests = detailOpen || listOpen
  const ranchesOpen = isDemo && hash === '#ranchos-afiliados'
  const applicationsOpen = isDemo && hash === '#afiliaciones'
  const withdrawalsOpen = isDemo && hash === '#afiliaciones/bajas'
  const inAffiliations = applicationsOpen || withdrawalsOpen
  const teamInvitationsOpen = isDemo && hash === '#equipo/invitaciones'
  const teamOpen = teamInvitationsOpen || (isDemo && hash === '#equipo')
  const historyOpen = isDemo && hash === '#historial'
  const contentId = detailOpen ? 'solicitud-detalle' : listOpen ? 'solicitudes-lista' : ranchesOpen ? 'ranchos-afiliados' :
    applicationsOpen ? 'afiliaciones-incorporaciones' : withdrawalsOpen ? 'afiliaciones-bajas' : teamOpen ? 'equipo' : historyOpen ? 'historial' : 'resumen'
  const activeSection = inRequests ? 'requests' : ranchesOpen ? 'ranches' : inAffiliations ? 'affiliations' :
    teamOpen ? 'team' : historyOpen ? 'history' : 'summary'
  const request = detailOpen ? demo.requests.find(({ id }) => requestHref(id) === hash) : undefined
  const { affiliationDecisions, affiliations } = demo
  const ranches = getRanchDirectory(affiliations.applications, affiliationDecisions)
  const withdrawals = getDemoWithdrawals(demo)
  const history = getInstitutionalHistory(demo)

  function recordAffiliationDecision(id: string, decision: AffiliationDecision) {
    setDemo((current) => applyAffiliationDecision(current, id, decision))
  }

  function updateInvitation(action: InvitationAction) {
    setDemo(applyDemoInvitation(demo, action, ranches))
  }

  useEffect(() => {
    const updateHash = () => setHash(window.location.hash)
    window.addEventListener('hashchange', updateHash)
    return () => window.removeEventListener('hashchange', updateHash)
  }, [])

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
      <Sidebar demo={isDemo} active={activeSection} />
      <div className={styles.portalView} hidden={inRequests || ranchesOpen || inAffiliations || teamOpen || historyOpen}>
        <Summary
          dataByPeriod={summaryByPeriod ?? toSummaryData(demo, history)}
          isDemo={isDemo}
          onReview={isDemo ? (id) => { window.location.hash = requestHref(id) } : undefined}
        />
      </div>
      {isDemo && (
        <div className={styles.portalView} hidden={!listOpen}>
          <RequestsPage requests={demo.requests} initialPeriod={demo.period} />
        </div>
      )}
      {ranchesOpen && <AffiliatedRanches ranches={ranches} decisions={affiliationDecisions} withdrawals={withdrawals}
        requests={demo.requests} animalsByRanch={Object.fromEntries(ranches.map(({ id }) => [id, getSharedAnimals(demo, id)]))} />}
      {applicationsOpen && <AffiliationApplications cases={affiliations.applications} decisions={affiliationDecisions} onDecision={recordAffiliationDecision} />}
      {withdrawalsOpen && <AffiliationWithdrawals cases={withdrawals} decisions={affiliationDecisions} onDecision={recordAffiliationDecision} />}
      {teamOpen && <Team ranches={ranches} invitations={demo.invitations} access={demo.teamAccess}
        showInvitations={teamInvitationsOpen} onInvitationAction={updateInvitation} onMemberAccess={(id, grant) => {
          setDemo(applyDemoMemberAccess(demo, id, grant, ranches))
        }} />}
      {isDemo && (
        <div className={styles.portalView} hidden={!historyOpen}>
          <InstitutionalHistory movements={history} initialPeriod={demo.period} />
        </div>
      )}
      {detailOpen && (request ? (
        <RequestDetail key={request.id} request={request} reviewers={getRequestReviewers(ranches, demo.teamAccess, request.ranch.id)} onAction={(action) => {
          const now = new Date()
          setDemo((state) => applyDemoAction(state, request.id, action, now))
        }} />
      ) : (
        <main className={ui.page} id="solicitud-detalle" tabIndex={-1}>
          <header className={ui.pageHeader}><h1>Solicitud no disponible</h1></header>
          <a href="#solicitudes">Volver a Solicitudes</a>
        </main>
      )
      )}
    </div>
  )
}

export default App
