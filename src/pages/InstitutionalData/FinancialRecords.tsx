import { useState } from 'react'
import { useResource } from '../../api/useResource'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import styles from './InstitutionalData.module.css'

type Entry = {
  id: string; ranch_id: string; fecha_hecho: string; tipo: string; categoria_codigo: string; descripcion: string
  importe_mxn: string; paid_amount_mxn: string; outstanding_amount_mxn: string; estado_pago: string
  contraparte: { nombre: string; referencia?: string; contacto?: string } | null
  fecha_pago: string | null; adjusts_entry_id: string | null; version: number
}
type Period = {
  id: string; periodo: string; status: string; confirmed_income_mxn: string; confirmed_expense_mxn: string
  pending_receivable_mxn: string; pending_payable_mxn: string
}
const concepts: Record<string, string> = { INCOME: 'Ingreso', EXPENSE: 'Egreso', PENDING: 'Pendiente', PAID: 'Pagado', OPEN: 'Abierto', CLOSED: 'Cerrado', PREPARED: 'Preparado' }

export function FinancialRecords({ ranch, scopePath }: { ranch: { id: string; name: string }; scopePath: string }) {
  const [view, setView] = useState<'entries' | 'periods'>('entries')
  return <section className={`${ui.panel} ${styles.filters}`}>
    <h2>Asientos y periodos · {ranch.name}</h2>
    <div className={ui.tabs} role="group" aria-label="Registros financieros">
      <button aria-pressed={view === 'entries'} onClick={() => setView('entries')}>Asientos</button>
      <button aria-pressed={view === 'periods'} onClick={() => setView('periods')}>Periodos</button>
    </div>
    {view === 'entries' ? <Entries ranchId={ranch.id} scopePath={scopePath} /> : <Periods scopePath={scopePath} />}
  </section>
}

function Entries({ ranchId, scopePath }: { ranchId: string; scopePath: string }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [filters, setFilters] = useState({ tipo: '', estado_pago: '', fecha_desde: '', fecha_hasta: '', ordering: '-fecha_hecho' })
  const [applied, setApplied] = useState(filters)
  const [selected, setSelected] = useState('')
  const path = `${scopePath}/financial-entries/`
  const params = new URLSearchParams({ page: String(page), page_size: '25' })
  for (const [name, value] of Object.entries(applied)) if (value) params.set(name, value)
  const entries = useResource<Entry[]>(`${path}?${params}`, revision)
  const detail = useResource<Entry>(selected ? `${path}${encodeURIComponent(selected)}/` : undefined, revision)
  const entry = detail.result?.data
  const retry = () => setRevision((value) => value + 1)
  return <>
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault()
      setApplied(filters)
      setPage(1)
      setSelected('')
    }}>
      <div className={styles.fields}>
        <label>Tipo de asiento<select value={filters.tipo} onChange={(event) => setFilters({ ...filters, tipo: event.target.value })}>
          <option value="">Todos</option><option value="INCOME">Ingresos</option><option value="EXPENSE">Egresos</option>
        </select></label>
        <label>Estado de pago<select value={filters.estado_pago} onChange={(event) => setFilters({ ...filters, estado_pago: event.target.value })}>
          <option value="">Todos</option><option value="PENDING">Pendiente</option><option value="PAID">Pagado</option>
        </select></label>
        <label>Desde<input type="date" max={filters.fecha_hasta || undefined} value={filters.fecha_desde}
          onChange={(event) => setFilters({ ...filters, fecha_desde: event.target.value })} /></label>
        <label>Hasta<input type="date" min={filters.fecha_desde || undefined} value={filters.fecha_hasta}
          onChange={(event) => setFilters({ ...filters, fecha_hasta: event.target.value })} /></label>
        <label>Orden<select value={filters.ordering} onChange={(event) => setFilters({ ...filters, ordering: event.target.value })}>
          <option value="-fecha_hecho">Más recientes primero</option><option value="fecha_hecho">Más antiguos primero</option>
        </select></label>
      </div>
      <button>Aplicar filtros</button>
    </form>
    <ResourceState {...entries} retry={retry} />
    {entries.result && <RanchTable label="Asientos del rancho" columns={['Fecha', 'Tipo', 'Descripción', 'Importe MXN', 'Estado', 'Acción']}
      rows={entries.result.data.filter((item) => item.ranch_id === ranchId).map((item) => ({ id: item.id, cells: [
        item.fecha_hecho, concepts[item.tipo] ?? item.tipo, item.descripcion, item.importe_mxn, concepts[item.estado_pago] ?? item.estado_pago,
        <button key="detail" type="button" className={ui.textAction} aria-expanded={selected === item.id} onClick={() => setSelected(item.id)}>Ver detalle</button>,
      ] }))} />}
    <Pager pagination={entries.result?.meta.pagination} onPage={(next) => { setSelected(''); setPage(next) }} />
    <ResourceState {...detail} retry={retry} />
    {entry && entry.id === selected && entry.ranch_id === ranchId && <section className={styles.form}>
      <h3>{entry.descripcion}</h3>
      <dl className={styles.facts}>{Object.entries({
        'Categoría': entry.categoria_codigo, 'Contraparte': entry.contraparte?.nombre || '—', 'Pago registrado': entry.fecha_pago || '—',
        'Monto pagado (MXN)': entry.paid_amount_mxn, 'Saldo pendiente (MXN)': entry.outstanding_amount_mxn,
        'Tipo de registro': entry.adjusts_entry_id ? 'Ajuste' : 'Original', 'Versión': entry.version,
      }).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <button type="button" className={ui.textAction} onClick={() => setSelected('')}>Cerrar detalle</button>
    </section>}
  </>
}

function Periods({ scopePath }: { scopePath: string }) {
  const [page, setPage] = useState(1)
  const [month, setMonth] = useState('')
  const [revision, setRevision] = useState(0)
  const params = new URLSearchParams({ page: String(page), page_size: '25' })
  if (month) params.set('periodo', month)
  const resource = useResource<Period[]>(`${scopePath}/financial-periods/?${params}`, revision)
  return <>
    <label>Periodo<input type="month" value={month} onChange={(event) => { setMonth(event.target.value); setPage(1) }} /></label>
    <ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {resource.result && <RanchTable label="Periodos financieros" columns={['Periodo', 'Estado', 'Cobros MXN', 'Pagos MXN', 'Por cobrar MXN', 'Por pagar MXN']}
      rows={resource.result.data.map((item) => ({ id: item.id, cells: [
        item.periodo, concepts[item.status] ?? item.status, item.confirmed_income_mxn, item.confirmed_expense_mxn,
        item.pending_receivable_mxn, item.pending_payable_mxn,
      ] }))} />}
    <Pager pagination={resource.result?.meta.pagination} onPage={setPage} />
  </>
}
