import { useState } from 'react'
import type { ReactNode } from 'react'
import type { DataView } from '../../app/routes'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { RanchData } from '../../api/types'
import ui from '../../components/ui/ui.module.css'
import { DataNavigation } from '../Connected/DataNavigation'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { RanchExports } from './RanchExports'
import { OfflineCopies } from './OfflineCopies'
import { RanchReports } from './RanchReports'
import styles from './InstitutionalData.module.css'

type Ranch = { id: string; name: string }
export function InstitutionalData({ view, associationId }: { view: DataView; associationId?: string }) {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const association = session.user?.memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === associationId)
  const permissions = new Set(Array.isArray(association?.permissions) ? association.permissions : [])
  const canReadRanches = permissions.has('affiliation.read_shared')
  const canReadReport = view === 'offline' ? permissions.has('animal.read') : view === 'exports' ? permissions.has('export.read_allowed') :
    permissions.has('animal.read') || permissions.has('finance.view')

  function report(ranch: Ranch, id: string) {
    const scopePath = `/associations/${encodeURIComponent(id)}/ranches/${encodeURIComponent(ranch.id)}`
    if (view === 'exports') return <RanchExports key={ranch.id} ranch={ranch} associationId={id} scopePath={scopePath} permissions={permissions} />
    return <RanchReports key={ranch.id} ranch={ranch} permissions={permissions} scopePath={scopePath} />
  }

  return <main id="datos" className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Reportes y datos</h1><p>Consulta los datos compartidos con la asociación activa.</p></div></header>
    <DataNavigation view={view} associationId={associationId} />
    {!associationId || !association ? <p>Selecciona una asociación para consultar sus reportes.</p> :
      !canReadRanches || !canReadReport ? <p>Tu perfil no tiene permiso para consultar esta sección.</p> :
      view === 'offline' && session.user ? <OfflineCopies key={`${session.user.id}:${associationId}`}
        userId={session.user.id} associationId={associationId} canReadBirths={permissions.has('birth.read')} /> :
      <AssociationRanches key={`${session.user?.id}:${session.generation}:${associationId}`} associationId={associationId}
        render={(ranch) => report(ranch, associationId)} />}
  </main>
}

function AssociationRanches({ associationId, render }: { associationId: string; render: (ranch: Ranch) => ReactNode }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState('')
  const resource = useResource<RanchData[]>(`/associations/${encodeURIComponent(associationId)}/ranches/?page=${page}&page_size=25`, revision)
  const options = resource.result?.data.filter((ranch) => ranch.affiliation?.association_id === associationId) ?? []
  const active = options.find((ranch) => ranch.id === selected)

  return <>
    <section className={`${ui.panel} ${styles.filters}`} aria-label="Rancho afiliado">
      <ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
      {resource.result && (options.length ? <label>Rancho afiliado
        <select value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">Selecciona un rancho</option>
          {options.map((ranch) => <option key={ranch.id} value={ranch.id}>{ranch.nombre}</option>)}
        </select>
      </label> : <p>No hay ranchos afiliados disponibles en esta asociación.</p>)}
      <Pager pagination={resource.result?.meta.pagination} onPage={(next) => { setSelected(''); setPage(next) }} />
    </section>
    {active && render({ id: active.id, name: active.nombre })}
  </>
}
