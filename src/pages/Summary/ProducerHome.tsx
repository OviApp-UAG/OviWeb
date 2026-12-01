import { useState } from 'react'
import type { InventoryData, Membership } from '../../api/types'
import { useResource } from '../../api/useResource'
import { canReviewRanchCaptures, canViewOwnAffiliations, hasGrant, reportEntry } from '../../app/workspace'
import ui from '../../components/ui/ui.module.css'
import { dateLabel } from '../Connected/animalLabels'
import { ResourceState } from '../Connected/ResourceState'
import styles from './Dashboard.module.css'

export function ProducerHome({ name, ranches }: { name?: string; ranches: readonly Membership[] }) {
  const [selectedRanch, setSelectedRanch] = useState('')
  const [revision, setRevision] = useState(0)
  const ranch = ranches.find((entry) => entry.scope_id === selectedRanch) ?? ranches.find((entry) => entry.principal) ?? ranches[0]
  const canReadAnimals = ranch && hasGrant(ranch, 'animal.read')
  const inventory = useResource<InventoryData>(canReadAnimals ? `/ranches/${encodeURIComponent(ranch.scope_id)}/inventory/` : undefined, revision)
  const count = inventory.result?.data
  const firstName = name?.trim().split(/\s+/)[0]
  const reports = reportEntry('producer', ranches)
  const canManageRanches = ranches.some(({ profile }) => profile === 'OWNER')
  const canViewAffiliations = ranches.some(canViewOwnAffiliations)
  const canReviewCaptures = ranches.some(canReviewRanchCaptures)
  return <main className={ui.page} id="resumen" tabIndex={-1}>
    <header className={ui.pageHeader}>
      <div><h1>{firstName ? `Hola, ${firstName}` : 'Inicio'}</h1><p>Consulta tu rebaño y sigue los trámites de tu rancho.</p></div>
    </header>
    <div className={styles.producerLayout}>
      <section className={styles.ranchPanel} aria-labelledby="ranch-overview">
        <span className={styles.context}>Mi rancho</span>
        <h2 id="ranch-overview">{ranch?.scope_name || (ranch ? 'Rancho sin nombre registrado' : 'Registra tu rancho')}</h2>
        {ranches.length > 1 && <label>Cambiar de rancho
          <select value={ranch?.scope_id} onChange={(event) => setSelectedRanch(event.target.value)}>
            {ranches.map((entry) => <option key={entry.scope_id} value={entry.scope_id}>{entry.scope_name || 'Rancho sin nombre registrado'}</option>)}
          </select>
        </label>}
        {ranch ? <>
          {count && <><dl className={styles.ranchFacts}>
            <div><dt>Animales vivos</dt><dd>{count.vivos.toLocaleString('es-MX')}</dd></div>
            <div><dt>Registros provisionales</dt><dd>{count.provisionales.length.toLocaleString('es-MX')}</dd></div>
          </dl><p className={styles.cutDate}>Inventario al {dateLabel(count.corte)}</p></>}
          {canReadAnimals && <ResourceState {...inventory} retry={() => setRevision((value) => value + 1)} />}
          <a className={styles.primaryLink} href={canReadAnimals ? `#datos/inventario?rancho=${encodeURIComponent(ranch.scope_id)}` : '#ranchos-propios'}>
            {canReadAnimals ? 'Abrir inventario' : 'Ir a mis ranchos'} <span aria-hidden="true">→</span>
          </a>
        </> : <><p>Agrega tu primer rancho para consultar el inventario y llevar los registros de tus animales.</p>
          <a className={styles.primaryLink} href="#ranchos-propios?registro=1">Registrar un rancho <span aria-hidden="true">→</span></a>
          <a className={styles.secondaryLink} href="#cuenta/invitaciones">Ver invitaciones recibidas</a></>}
      </section>
      {ranch && (canManageRanches || canViewAffiliations || canReviewCaptures || reports) && <section className={`${ui.panel} ${styles.quickLinks}`} aria-labelledby="ranch-actions">
        <h2 id="ranch-actions">Acciones del rancho</h2>
        {canManageRanches && <a href="#ranchos-propios"><span>Administrar mis ranchos<small>Datos del rancho y personas con acceso</small></span><span aria-hidden="true">→</span></a>}
        {canViewAffiliations && <a href="#afiliaciones/propias"><span>Ver mis afiliaciones<small>Solicitudes, bajas y documentos compartidos</small></span><span aria-hidden="true">→</span></a>}
        {canReviewCaptures && <a href="#solicitudes/sincronizacion"><span>Revisar capturas<small>Registros enviados desde el celular</small></span><span aria-hidden="true">→</span></a>}
        {reports && <a href={reports}><span>Reportes y datos<small>Consulta los registros disponibles para tu perfil</small></span><span aria-hidden="true">→</span></a>}
      </section>}
    </div>
  </main>
}
