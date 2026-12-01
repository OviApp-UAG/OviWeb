import { useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import ui from '../../components/ui/ui.module.css'
import { getSummaryPeriod } from '../../features/association/period'
import type { SummaryData } from '../../features/association/types'
import { ResourceState } from '../Connected/ResourceState'
import { Summary } from './Summary'

export function ConnectedSummary({ associationId }: { associationId?: string }) {
  const session = useSession()
  const [revision, setRevision] = useState(0)
  const summary = useResource<SummaryData>(associationId ? '/associations/' + encodeURIComponent(associationId) + '/demo-summary/' : undefined, revision)
  if (session.phase !== 'authenticated') return null
  if (summary.result) return <Summary dataByPeriod={{ [getSummaryPeriod()]: summary.result.data }} />
  return <main className={ui.page} id="resumen" tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Resumen</h1><p>Solicitudes y expedientes de la asociación.</p></div></header>
    {associationId ? <ResourceState {...summary} retry={() => setRevision((value) => value + 1)} /> :
      <div><p>Para consultar el portal necesitas un vínculo activo con una asociación.</p>
        <a href="#cuenta/invitaciones">Consultar invitaciones de asociaciones</a></div>}
  </main>
}
