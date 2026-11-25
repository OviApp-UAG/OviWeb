import { useEffect, useState } from 'react'
import { Sidebar } from './Sidebar'
import { RequestDetail } from './summary/RequestDetail'
import { Summary } from './summary/Summary'
import { applyDemoAction, loadDemo, saveDemo, toSummaryData } from './summary/demo'
import type { SummaryData } from './summary/types'
import './App.css'

function App({ summaryByPeriod }: { summaryByPeriod?: Readonly<Record<string, SummaryData>> }) {
  const isDemo = summaryByPeriod === undefined
  const [demo, setDemo] = useState(loadDemo)
  const [reviewId, setReviewId] = useState<string>()
  const request = isDemo ? demo.requests.find(({ id }) => id === reviewId) : undefined

  useEffect(() => {
    if (isDemo) saveDemo(demo)
  }, [demo, isDemo])

  return (
    <div className="portal">
      <a className="skip-link" href="#resumen">Ir al contenido</a>
      <Sidebar demo={isDemo} />
      <Summary
        dataByPeriod={summaryByPeriod ?? toSummaryData(demo)}
        isDemo={isDemo}
        onReview={isDemo ? setReviewId : undefined}
      />
      {request && (
        <RequestDetail
          key={request.id}
          request={request}
          onClose={() => setReviewId(undefined)}
          onAction={(action, reason) => {
            const now = new Date()
            setDemo((state) => applyDemoAction(state, request.id, action, reason, now))
          }}
        />
      )}
    </div>
  )
}

export default App
