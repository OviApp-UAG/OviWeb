import { useState } from 'react'
import type { ReactNode } from 'react'
import { dataRoutes } from '../../app/routes'
import type { DataView } from '../../app/routes'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { Membership, RanchData } from '../../api/types'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { RanchExports } from './RanchExports'
import { RanchReports } from './RanchReports'
import styles from './InstitutionalData.module.css'

type Ranch = { id: string; name: string }
type ViewProps = { view: DataView; associationId?: string }

export function InstitutionalData({ view, associationId }: ViewProps) {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  return <main id="datos" className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Reportes y datos</h1><p>Consulta información autorizada por rancho.</p></div></header>
    <nav className={ui.sectionNav} aria-label="Secciones de reportes y datos">
      {Object.entries(dataRoutes).map(([href, item]) =>
        <a key={href} href={href} aria-current={view === item.view ? 'page' : undefined}>{item.label}</a>)}
    </nav>
    {view === 'offline' && <p>La consulta sin conexión requiere copias protegidas y con vigencia comprobable. Aún no está disponible en el portal.</p>}
    {(view === 'indicators' || view === 'exports') && <ReportScope
      key={`${session.user?.id}:${session.generation}:${associationId}:${view}`}
      view={view} associationId={associationId} memberships={session.user?.memberships ?? []} />}
  </main>
}

function grants(membership?: Membership) {
  const permissions = membership?.permissions
  return new Set(Array.isArray(permissions) && permissions.every((item) => typeof item === 'string') ? permissions : [])
}

function ReportScope({ view, associationId, memberships }: {
  view: 'indicators' | 'exports'; associationId?: string; memberships: readonly Membership[]
}) {
  const [source, setSource] = useState<'association' | 'owned'>('association')
  const [selectedOwnId, setSelectedOwnId] = useState('')
  const ownRanches = memberships.filter((item) => item.scope_type === 'RANCH' && item.profile === 'OWNER')
  const selectedOwn = ownRanches.find((item) => item.scope_id === selectedOwnId)
  const association = memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === associationId)
  const permissions = grants(association)

  function report(ranch: Ranch, membership?: Membership) {
    const allowed = membership ? grants(membership) : permissions
    const own = Boolean(membership)
    const ranchPath = `/ranches/${encodeURIComponent(ranch.id)}`
    const scopePath = own ? ranchPath : `/associations/${encodeURIComponent(associationId ?? '')}${ranchPath}`
    if (view === 'exports') return <RanchExports key={`${source}:${ranch.id}`} ranch={ranch} permissions={allowed}
      associationId={own ? undefined : associationId} scopePath={scopePath} />
    return <RanchReports key={`${source}:${ranch.id}`} ranch={ranch} permissions={allowed} own={own} scopePath={scopePath} />
  }

  return <>
    {ownRanches.length > 0 && <div className={ui.tabs} role="group" aria-label="Ámbito del reporte">
      <button type="button" aria-pressed={source === 'association'} onClick={() => setSource('association')}>Asociación activa</button>
      <button type="button" aria-pressed={source === 'owned'} onClick={() => setSource('owned')}>Ranchos propios</button>
    </div>}
    {source === 'owned' ? <>
      <section className={`${ui.panel} ${styles.filters}`} aria-label="Rancho propio">
        <label>Rancho propio
          <select value={selectedOwnId} onChange={(event) => setSelectedOwnId(event.target.value)}>
            <option value="">Selecciona un rancho</option>
            {ownRanches.map((entry) => <option value={entry.scope_id} key={entry.id}>{entry.scope_name}</option>)}
          </select>
        </label>
      </section>
      {selectedOwn && report({ id: selectedOwn.scope_id, name: selectedOwn.scope_name }, selectedOwn)}
    </> : associationId && association && permissions.has('affiliation.read_shared') ?
      <AssociationRanches associationId={associationId} render={report} /> :
      <p>{association ? 'Tu perfil necesita permiso de lectura de expedientes para elegir un rancho afiliado.' : 'Selecciona una asociación para consultar sus ranchos afiliados.'}</p>}
  </>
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
