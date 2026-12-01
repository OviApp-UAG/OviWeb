import { useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { AnimalData, GenealogyData, InventoryData, RanchData } from '../../api/types'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from './ResourceState'
import { AnimalRecord } from './AnimalRecord'
import { animalRegistry, animalSex, animalStage, dateLabel } from './animalLabels'
import { DataNavigation } from './DataNavigation'
import styles from './Connected.module.css'

export function RanchesPage({ initialRanchId }: { initialRanchId?: string }) {
  const session = useSession()
  const [selected, setSelected] = useState<string>()
  const ranches = session.user?.memberships.filter((entry) => entry.scope_type === 'RANCH' && entry.permissions.includes('animal.read')) ?? []
  const ranchId = selected ?? initialRanchId ?? (ranches.length === 1 ? ranches[0].scope_id : '')
  const current = ranches.find((entry) => entry.scope_id === ranchId)
  return <main id="datos" className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Inventario del rebaño</h1><p>Consulta el rebaño y abre la ficha de cada animal.</p></div></header>
    <DataNavigation view="inventory" />
    {current ? <RanchInventory key={`${session.user?.id}:${session.generation}:${current.scope_id}`}
      ranch={{ id: current.scope_id, nombre: current.scope_name }} close={() => setSelected('')} /> :
      ranches.length ? <section className={`${ui.panel} ${styles.panel}`}>
        <h2>Elige un rancho</h2>
        <div className={styles.fields}>{ranches.map((entry) => <button key={entry.scope_id} type="button"
          onClick={() => setSelected(entry.scope_id)}>{entry.scope_name}</button>)}</div>
      </section> : <p>No tienes un rancho con acceso al inventario.</p>}
  </main>
}

function RanchInventory({ ranch, close }: { ranch: Pick<RanchData, 'id' | 'nombre'>; close: () => void }) {
  const [date, setDate] = useState('')
  const [cut, setCut] = useState('')
  const [folio, setFolio] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [animal, setAnimal] = useState<AnimalData>()
  const [record, setRecord] = useState(false)
  const params = new URLSearchParams({ page: String(page), page_size: '25' })
  if (cut) params.set('fecha_corte', cut)
  if (filter) params.set('folio', filter)
  const summary = useResource<InventoryData>(`/ranches/${ranch.id}/inventory/${cut ? `?fecha_corte=${cut}` : ''}`, revision)
  const animals = useResource<AnimalData[]>(`/ranches/${ranch.id}/animals/?${params}`, revision)
  return <section aria-labelledby="ranch-inventory-title" className={`${ui.panel} ${styles.panel}`}>
    <button type="button" className={ui.textAction} onClick={close}>Volver a ranchos</button>
    <h2 id="ranch-inventory-title">{ranch.nombre}</h2>
    {animal ? (record ? <AnimalRecord key={animal.id} ranchId={ranch.id} animal={animal} close={() => setAnimal(undefined)} /> :
      <Genealogy key={animal.id} ranchId={ranch.id} animal={animal} close={() => setAnimal(undefined)} />) : <>
    <form className={styles.fields} onSubmit={(event) => { event.preventDefault(); setCut(date); setFilter(folio.trim()); setPage(1); setRevision(revision + 1) }}><label>Inventario al día<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label><label>Folio del animal<input value={folio} onChange={(event) => setFolio(event.target.value)} maxLength={20} /></label><button>Consultar rebaño</button></form>
    <ResourceState {...summary} retry={() => setRevision(revision + 1)} />
    {summary.result && <><p>Inventario del rancho al {dateLabel(summary.result.data.corte)}</p><dl className={styles.facts}>{Object.entries({ Vivos: summary.result.data.vivos, Provisionales: summary.result.data.provisionales.length, Muertos: summary.result.data.muertos.length, Salidos: summary.result.data.salidos.length, Extraviados: summary.result.data.extraviados.length }).map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}</dl></>}
    <ResourceState {...animals} retry={() => setRevision(revision + 1)} />
    {animals.result && <><RanchTable label={`Animales de ${ranch.nombre}`} columns={['Folio', 'Sexo', 'Raza', 'Nacimiento', 'Etapa', 'Registro', 'Consulta']} rows={animals.result.data.map((row) => ({ id: row.id, cells: [row.folio || 'Sin folio', animalSex[row.sexo] ?? '—', row.raza_codigo || '—', dateLabel(row.fecha_nacimiento), animalStage[row.etapa?.etapa ?? ''] ?? '—', animalRegistry[row.estado_registro] ?? '—', <div key="consultas">
      <button type="button" className={ui.textAction} onClick={() => { setRecord(true); setAnimal(row) }}>Abrir ficha</button>
      <button type="button" className={ui.textAction} onClick={() => { setRecord(false); setAnimal(row) }}>Ver genealogía</button>
    </div>] }))} /><Pager pagination={animals.result.meta.pagination} onPage={(next) => { setAnimal(undefined); setPage(next) }} /></>}
    </>}
  </section>
}
function Genealogy({ ranchId, animal, close }: { ranchId: string; animal: AnimalData; close: () => void }) {
  const [revision, setRevision] = useState(0)
  const resource = useResource<GenealogyData>(`/ranches/${ranchId}/animals/${animal.id}/genealogy/`, revision)
  const nodes = resource.result?.data.nodos || []
  function name(id: string | null) { if (id === animal.id) return animal.folio || 'Animal sin folio'; const node = nodes.find((item) => item.id === id); return node?.accesible ? node.folio || 'Animal sin folio' : 'Referencia de acceso restringido' }
  return <section className={styles.panel} aria-labelledby="genealogy-title"><button type="button" className={ui.textAction} onClick={close}>Volver al rebaño</button><h3 id="genealogy-title">Genealogía · {animal.folio || 'Sin folio'}</h3><ResourceState {...resource} retry={() => setRevision(revision + 1)} />{resource.result && <><p>{resource.result.data.aviso}</p><RanchTable label="Vínculos genealógicos" columns={['Descendiente', 'Parentesco', 'Progenitor', 'Certeza', 'Observación']} rows={resource.result.data.vinculos.map((link, index) => ({ id: String(index), cells: [name(link.hijo_id), link.rol === 'MOTHER' ? 'Madre' : 'Padre', link.progenitor_id ? name(link.progenitor_id) : link.referencia_externa?.nombre_o_identificador || 'Sin identificar', link.tipo === 'UNKNOWN' ? 'Sin registro' : link.certeza, link.requiere_revision ? 'Requiere revisión' : link.motivo || '—'] }))} /></>}</section>
}
