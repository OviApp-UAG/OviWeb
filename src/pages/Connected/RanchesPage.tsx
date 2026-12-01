import { useState } from 'react'
import { useResource } from '../../api/useResource'
import type { AnimalData, GenealogyData, InventoryData, RanchData } from '../../api/types'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from './ResourceState'
import { AnimalRecord } from './AnimalRecord'
import { dataRoutes } from '../../app/routes'
import styles from './Connected.module.css'

const sexes: Record<string, string> = { MALE: 'Macho', FEMALE: 'Hembra', UNDETERMINED: 'Sin determinar' }
export function RanchesPage({ inventory = false }: { inventory?: boolean }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<RanchData>()
  const ranches = useResource<RanchData[]>(`/ranches/?page=${page}&page_size=25${query ? `&nombre=${encodeURIComponent(query)}` : ''}`, revision)
  return <main id={inventory ? 'datos' : 'ranchos-afiliados'} className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>{inventory ? 'Inventario por rancho' : 'Ranchos autorizados'}</h1><p>Consulta los ranchos que tu cuenta tiene permiso de ver.</p></div><div><a href="#ranchos-propios">Gestionar ranchos propios</a> · <a href="#cuenta/invitaciones">Ver invitaciones</a></div></header>
    {inventory && <nav className={ui.sectionNav} aria-label="Reportes">{Object.entries(dataRoutes).map(([href, item]) =>
      <a key={href} href={href} aria-current={item.view === 'inventory' ? 'page' : undefined}>{item.label}</a>)}</nav>}
    <form className={styles.fields} onSubmit={(event) => { event.preventDefault(); setSelected(undefined); setQuery(search.trim()); setPage(1); setRevision(revision + 1) }}><label>Buscar rancho<input value={search} onChange={(event) => setSearch(event.target.value)} maxLength={120} /></label><button>Buscar</button></form>
    <ResourceState {...ranches} retry={() => setRevision(revision + 1)} />
    {ranches.result && <><RanchTable label="Ranchos autorizados" columns={['Rancho', 'Ubicación', 'UPP', 'Afiliación', 'Consulta']} rows={ranches.result.data.map((ranch) => ({ id: ranch.id, cells: [ranch.nombre, [ranch.localidad, ranch.municipio, ranch.estado].filter(Boolean).join(', ') || 'Sin ubicación registrada', ranch.upp || 'Sin UPP registrada', ranch.affiliation?.status || 'Sin afiliación', <button key="inventory" type="button" className={styles.action} aria-pressed={selected?.id === ranch.id} onClick={() => setSelected(ranch)}>Ver inventario</button>] }))} /><Pager pagination={ranches.result.meta.pagination} onPage={(next) => { setSelected(undefined); setPage(next) }} /></>}
    {selected && <RanchInventory key={selected.id} ranch={selected} close={() => setSelected(undefined)} />}
  </main>
}

function RanchInventory({ ranch, close }: { ranch: RanchData; close: () => void }) {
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
    <div className={styles.pager}><h2 id="ranch-inventory-title">Inventario · {ranch.nombre}</h2><button type="button" onClick={close}>Cerrar consulta</button></div>
    <form className={styles.fields} onSubmit={(event) => { event.preventDefault(); setCut(date); setFilter(folio.trim()); setPage(1); setAnimal(undefined); setRevision(revision + 1) }}><label>Fecha de corte<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label><label>Folio del animal<input value={folio} onChange={(event) => setFolio(event.target.value)} maxLength={20} /></label><button>Consultar</button></form>
    <p>Sin fecha se consulta el corte actual del rancho ({ranch.timezone}). El folio filtra la lista de animales; los totales corresponden al rancho completo.</p>
    <ResourceState {...summary} retry={() => setRevision(revision + 1)} />
    {summary.result && <><p>Corte: {summary.result.data.corte}</p><dl className={styles.facts}>{Object.entries({ Vivos: summary.result.data.vivos, Provisionales: summary.result.data.provisionales.length, Muertos: summary.result.data.muertos.length, Salidos: summary.result.data.salidos.length, Extraviados: summary.result.data.extraviados.length }).map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}</dl></>}
    <ResourceState {...animals} retry={() => setRevision(revision + 1)} />
    {animals.result && <><RanchTable label={`Animales de ${ranch.nombre}`} columns={['Folio', 'Sexo', 'Raza', 'Nacimiento', 'Etapa', 'Registro', 'Consulta']} rows={animals.result.data.map((row) => ({ id: row.id, cells: [row.folio || 'Sin folio', sexes[row.sexo] || row.sexo, row.raza_codigo || 'Sin raza registrada', row.fecha_nacimiento || 'Sin fecha registrada', row.etapa?.etapa || 'Sin etapa determinada', row.estado_registro, <div key="consultas">
      <button type="button" className={ui.textAction} onClick={() => { setRecord(true); setAnimal(row) }}>Abrir ficha</button>
      <button type="button" className={ui.textAction} onClick={() => { setRecord(false); setAnimal(row) }}>Ver genealogía</button>
    </div>] }))} /><Pager pagination={animals.result.meta.pagination} onPage={(next) => { setAnimal(undefined); setPage(next) }} /></>}
    {animal && (record ? <AnimalRecord key={animal.id} ranchId={ranch.id} animal={animal} close={() => setAnimal(undefined)} /> :
      <Genealogy key={animal.id} ranchId={ranch.id} animal={animal} close={() => setAnimal(undefined)} />)}
  </section>
}
function Genealogy({ ranchId, animal, close }: { ranchId: string; animal: AnimalData; close: () => void }) {
  const [revision, setRevision] = useState(0)
  const resource = useResource<GenealogyData>(`/ranches/${ranchId}/animals/${animal.id}/genealogy/`, revision)
  const nodes = resource.result?.data.nodos || []
  function name(id: string | null) { if (id === animal.id) return animal.folio || 'Animal sin folio'; const node = nodes.find((item) => item.id === id); return node?.accesible ? node.folio || 'Animal sin folio' : 'Referencia de acceso restringido' }
  return <section className={styles.panel} aria-labelledby="genealogy-title"><div className={styles.pager}><h2 id="genealogy-title">Genealogía · {animal.folio || 'Sin folio'}</h2><button type="button" onClick={close}>Cerrar genealogía</button></div><ResourceState {...resource} retry={() => setRevision(revision + 1)} />{resource.result && <><p>{resource.result.data.aviso}</p><RanchTable label="Vínculos genealógicos" columns={['Descendiente', 'Parentesco', 'Progenitor o referencia', 'Certeza', 'Observación']} rows={resource.result.data.vinculos.map((link, index) => ({ id: String(index), cells: [name(link.hijo_id), link.rol === 'MOTHER' ? 'Madre' : 'Padre', link.progenitor_id ? name(link.progenitor_id) : link.referencia_externa?.nombre_o_identificador || 'Sin identificar', link.tipo === 'UNKNOWN' ? 'Sin registro' : link.certeza, link.requiere_revision ? 'Requiere revisión' : link.motivo || '—'] }))} /></>}</section>
}
