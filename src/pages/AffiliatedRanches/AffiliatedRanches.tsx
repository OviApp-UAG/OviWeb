import { useState } from 'react'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import { RanchRecord } from '../../components/RanchRecord/RanchRecord'
import type { AuthorizedAncestor } from '../../components/AnimalGenealogy/AnimalGenealogy'
import ui from '../../components/ui/ui.module.css'
import { formatDate } from '../../features/association/affiliations'
import type { AffiliationCase, AffiliationDecision, Animal, Ranch } from '../../features/association/affiliations'
import type { AssociationRequest } from '../../features/association/requests'
import styles from './AffiliatedRanches.module.css'

const columns = ['Rancho', 'Municipio y estado', 'Responsable del rancho', 'Fecha de afiliación', 'Técnico asignado', 'Estado de afiliación', 'Acción']
const normalize = (value: string) => value.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')

export function AffiliatedRanches({ ranches, decisions, withdrawals, requests, animalsByRanch, ancestorsByRanch }: {
  ranches: readonly Ranch[]
  decisions: Readonly<Record<string, AffiliationDecision>>
  withdrawals: readonly AffiliationCase[]
  requests: readonly AssociationRequest[]
  animalsByRanch: Readonly<Record<string, readonly Animal[]>>
  ancestorsByRanch?: Readonly<Record<string, Readonly<Record<string, readonly AuthorizedAncestor[]>>>>
}) {
  const [name, setName] = useState('')
  const [municipality, setMunicipality] = useState('')
  const [technician, setTechnician] = useState('')
  const [status, setStatus] = useState('')
  const [selectedId, setSelectedId] = useState<string>()
  const filters = [
    { label: 'Municipio', empty: 'Todos los municipios', value: municipality, update: setMunicipality, options: ranches.map((ranch) => ranch.municipality) },
    { label: 'Técnico', empty: 'Todos los técnicos', value: technician, update: setTechnician, options: ranches.flatMap((ranch) => ranch.technician ? [ranch.technician] : []) },
    { label: 'Estado', empty: 'Todos los estados', value: status, update: setStatus, options: ranches.map((ranch) => ranch.status) },
  ]
  const filtered = ranches.filter((ranch) => normalize(ranch.name).includes(normalize(name)) &&
    (!municipality || ranch.municipality === municipality) &&
    (!technician || ranch.technician === technician) &&
    (!status || ranch.status === status))
  const selected = filtered.find((ranch) => ranch.id === selectedId) ?? filtered[0]
  const rows = filtered.map((ranch) => ({
    id: ranch.id,
    cells: [
      ranch.name, ranch.municipality, ranch.owner, ranch.affiliationDate ? formatDate(ranch.affiliationDate) : '—',
      ranch.technician ?? 'Sin asignar', <span key="status" className={styles.status} data-status={ranch.status}>{ranch.status}</span>,
      <button key="record" className={ui.textAction} type="button" aria-label={`Ver expediente de ${ranch.name}`} onClick={() => {
        setSelectedId(ranch.id)
        document.getElementById('expediente-rancho')?.focus({ preventScroll: true })
        document.getElementById('expediente-rancho')?.scrollIntoView({ block: 'start' })
      }}>Ver expediente</button>,
    ],
  }))

  return (
    <main className={ui.page} id="ranchos-afiliados" tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div>
          <h1>Ranchos afiliados</h1>
          <p>Consulta los ranchos vinculados a la asociación y su información compartida.</p>
        </div>
      </header>
      <nav className={ui.sectionNav} aria-label="Expedientes institucionales">
        <a href="#ranchos-afiliados" aria-current="page">Ranchos afiliados</a>
        <a href="#ranchos-afiliados/archivo">Archivo institucional</a>
      </nav>
      <div className={`${ui.panel} ${styles.filters}`} role="group" aria-label="Filtros de ranchos">
        <label>Nombre<input type="search" placeholder="Buscar rancho" value={name} onChange={(event) => setName(event.target.value)} /></label>
        {filters.map(({ label, empty, value, update, options }) => (
          <label key={label}>{label}
            <select value={value} onChange={(event) => update(event.target.value)}>
              <option value="">{empty}</option>
              {[...new Set(options)].sort((a, b) => a.localeCompare(b, 'es-MX')).map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className={styles.tableHeading}><strong role="status">{rows.length} {rows.length === 1 ? 'rancho' : 'ranchos'}</strong><span>Solo información institucional compartida</span></div>
      <RanchTable label="Ranchos vinculados" columns={columns} rows={rows} />
      <section className={styles.record} id="expediente-rancho" tabIndex={-1} aria-labelledby="ranch-record-title" hidden={!selected}>
        <h2 id="ranch-record-title">Expediente del rancho</h2>
        {selected && <RanchRecord key={selected.id} ranch={selected} withdrawal={decisions[`baja-${selected.id}`]}
          withdrawalCase={withdrawals.find(({ ranch }) => ranch.id === selected.id)}
          requests={requests.filter(({ ranch }) => ranch.id === selected.id)} animals={animalsByRanch[selected.id] ?? []}
          ancestorsByAnimal={ancestorsByRanch?.[selected.id]} />}
      </section>
    </main>
  )
}
