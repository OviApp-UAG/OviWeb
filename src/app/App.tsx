import { useEffect, useState } from 'react'
import { Sidebar } from '../components/Sidebar/Sidebar'
import { RequestDetail } from '../pages/RequestDetail/RequestDetail'
import { RequestsPage } from '../pages/Requests/RequestsPage'
import { requestHref } from '../features/association/requests'
import { Summary } from '../pages/Summary/Summary'
import { applyDemoAction, createDemo, toSummaryData } from '../features/association/demo'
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
  const contentId = detailOpen ? 'solicitud-detalle' : listOpen ? 'solicitudes-lista' : 'resumen'
  const request = detailOpen ? demo.requests.find(({ id }) => requestHref(id) === hash) : undefined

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
      <Sidebar demo={isDemo} active={inRequests ? 'requests' : hash === '#actividad' ? 'history' : 'summary'} />
      <div className={styles.portalView} hidden={inRequests}>
        <Summary
          dataByPeriod={summaryByPeriod ?? toSummaryData(demo)}
          isDemo={isDemo}
          onReview={isDemo ? (id) => { window.location.hash = requestHref(id) } : undefined}
        />
      </div>
      {isDemo && (
        <div className={styles.portalView} hidden={!listOpen}>
          <RequestsPage requests={demo.requests} initialPeriod={demo.period} />
        </div>
      )}
      {detailOpen && (request ? (
        <RequestDetail key={request.id} request={request} onAction={(action) => {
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
