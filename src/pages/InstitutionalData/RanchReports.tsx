import { useState } from 'react'
import { useResource } from '../../api/useResource'
import type { AnimalData } from '../../api/types'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { animalLabel } from '../Connected/animalLabels'
import { FinancialRecords } from './FinancialRecords'
import { FinancialCommands } from './FinancialCommands'
import styles from './InstitutionalData.module.css'

type Ranch = { id: string; name: string }
type Dates = { from: string; to: string; cut: string }
const emptyDates = { from: '', to: '', cut: '' }
const indicatorPermissions = {
  INVENTARIO_VIVO_CORTE: [], MORTALIDAD_GENERAL_PERIODO: [],
  PRENEZ_POR_CAMPANA: ['reproduction.read'], PARTO_GESTACION_CONFIRMADA: ['reproduction.read', 'birth.read'],
  PROLIFICIDAD: ['birth.read'], MORTINATALIDAD: ['birth.read'], MORTALIDAD_PREDESTETE: ['birth.read'], TASA_DESTETE_COHORTE: ['birth.read'],
  GANANCIA_DIARIA_PESO: ['measurement.read'], SALDO_CAJA_PERIODO: ['finance.view'],
} as const
const qualities: Record<string, string> = { FINAL: 'Definitivo', PROVISIONAL: 'Provisional', NOT_CALCULABLE: 'No calculable' }
const numeric = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 4 })

type Indicator = {
  codigo: string; nombre: string; formula: string; valor: number | null; unidad: string
  numerador: number | null; denominador: number | null; fecha_corte: string
  fecha_desde: string | null; fecha_hasta: string | null; quality: string; explanation: string | null
  coverage: { observed: number; total: number }; definition_version: string; calculation_version: number
}

type CashReport = {
  fecha_desde: string; fecha_hasta: string; moneda: string; saldo_caja_mxn: string;
  cobros_confirmados_mxn: string; pagos_operativos_confirmados_mxn: string; pagos_inversion_confirmados_mxn: string;
  pagos_confirmados_total_mxn: string; compromisos_por_cobrar_mxn: string; compromisos_por_pagar_mxn: string
}

type Formula = { id: string; version: number; nombre: string; base: string; status: string }
type FeedBudget = {
  presupuesto_estimado_mxn: string | null; dias_periodo: number; cantidad_animales: number; moneda: string
  faltantes: string[]; supuestos: { base: string; cantidad_diaria_kg_por_animal: string | null; costo_estimado_mxn_kg: string | null }
}

function datesQuery(dates: Dates) {
  const params = new URLSearchParams()
  if (dates.from) params.set('fecha_desde', dates.from)
  if (dates.to) params.set('fecha_hasta', dates.to)
  if (dates.cut) params.set('fecha_corte', dates.cut)
  return params
}

function dateRangeError(dates: Dates) {
  if (dates.from && dates.to && dates.from > dates.to) return 'La fecha inicial debe ser anterior o igual a la final.'
  if (dates.cut && (dates.from > dates.cut || dates.to > dates.cut)) return 'El periodo no puede superar la fecha de corte.'
  return ''
}

function DateFields({ dates, setDates, cut, required }: { dates: Dates; setDates: (dates: Dates) => void; cut?: boolean; required?: boolean }) {
  return <div className={styles.fields}>
    <label>Desde<input required={required} type="date" value={dates.from}
      onChange={(event) => setDates({ ...dates, from: event.target.value })} /></label>
    <label>Hasta<input required={required} type="date" value={dates.to}
      onChange={(event) => setDates({ ...dates, to: event.target.value })} /></label>
    {cut && <label>Fecha de corte<input type="date" value={dates.cut}
      onChange={(event) => setDates({ ...dates, cut: event.target.value })} /></label>}
  </div>
}

export function RanchReports({ ranch, permissions, own, scopePath }: {
  ranch: Ranch; permissions: ReadonlySet<string>; own: boolean; scopePath: string
}) {
  const [report, setReport] = useState<'indicators' | 'cash' | 'feed' | 'records'>('indicators')
  const [financeRevision, setFinanceRevision] = useState(0)
  const cash = permissions.has('finance.view')
  const canManage = own && (permissions.has('finance.capture') || permissions.has('finance.close'))
  const feed = own && cash && permissions.has('nutrition.read') && permissions.has('animal.read')
  const active = report === 'cash' && cash || report === 'records' && (cash || canManage) || report === 'feed' && feed ? report : 'indicators'
  return <>
    {(cash || feed || canManage) && <div className={ui.tabs} role="group" aria-label="Tipo de reporte">
      <button type="button" aria-pressed={active === 'indicators'} onClick={() => setReport('indicators')}>Indicadores</button>
      {cash && <button type="button" aria-pressed={active === 'cash'} onClick={() => setReport('cash')}>Flujo de caja</button>}
      {feed && <button type="button" aria-pressed={active === 'feed'} onClick={() => setReport('feed')}>Presupuesto alimentario</button>}
      {(cash || canManage) && <button type="button" aria-pressed={active === 'records'} onClick={() => setReport('records')}>Asientos y periodos</button>}
    </div>}
    {active === 'indicators' && <Indicators ranch={ranch} permissions={permissions} finance={cash} scopePath={scopePath} own={own} />}
    {active === 'cash' && <CashFlow ranch={ranch} scopePath={scopePath} />}
    {active === 'feed' && <FeedBudgetReport ranch={ranch} />}
    {active === 'records' && <>
      {cash && <FinancialRecords key={financeRevision} ranch={ranch} scopePath={scopePath} />}
      {canManage && <FinancialCommands ranchId={ranch.id} permissions={permissions} onChanged={() => setFinanceRevision((value) => value + 1)} />}
    </>}
  </>
}

function Indicators({ ranch, permissions, finance, scopePath, own }: {
  ranch: Ranch; permissions: ReadonlySet<string>; finance: boolean; scopePath: string; own: boolean
}) {
  const [dates, setDates] = useState(emptyDates)
  const [cohort, setCohort] = useState('')
  const [applied, setApplied] = useState<Dates & { cohort: string }>()
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const codes = Object.entries(indicatorPermissions).filter(([code, needed]) =>
    needed.every((permission) => permissions.has(permission)) && (code !== 'SALDO_CAJA_PERIODO' || finance && applied?.from && applied.to))
  const params = applied && datesQuery(applied)
  if (applied?.cohort) params?.set('cohorte_id', applied.cohort)
  if (params && own && codes.length) params.set('codigos', codes.map(([code]) => code).join(','))
  const allowed = permissions.has('animal.read')
  const resource = useResource<Indicator[]>(allowed && params ? `${scopePath}/indicators/?${params}` : undefined, revision)
  return <section className={`${ui.panel} ${styles.filters}`}>
    <h2>Indicadores · {ranch.name}</h2>
    {allowed ? <>
      <form className={styles.form} onSubmit={(event) => {
        event.preventDefault()
        const value = cohort.trim().toLowerCase()
        const issue = dateRangeError(dates) || (value && !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
          ? 'La referencia de la cohorte no es válida.' : '')
        setError(issue)
        if (issue) return
        setApplied({ ...dates, cohort: value })
        setRevision((value) => value + 1)
      }}>
        <DateFields dates={dates} setDates={setDates} cut />
        <details><summary>Filtrar por grupo de animales</summary><label>Referencia del grupo<input value={cohort} onChange={(event) => setCohort(event.target.value)} maxLength={40} /></label></details>
        <button>Consultar indicadores</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
      {resource.result && <RanchTable label="Indicadores del rancho"
        columns={['Indicador y fórmula', 'Resultado', 'Numerador', 'Denominador', 'Cobertura y calidad', 'Periodo y corte']}
        rows={resource.result.data.map((item) => ({ id: item.codigo, cells: [
          <div className={styles.stacked} key="indicator"><strong>{item.nombre}</strong><span>{item.formula}</span>
            <small>Definición {item.definition_version} · cálculo {item.calculation_version}</small></div>,
          item.valor == null ? '—' : `${numeric.format(item.valor)} ${item.unidad}`,
          item.numerador == null ? '—' : numeric.format(item.numerador), item.denominador == null ? '—' : numeric.format(item.denominador),
          <div className={styles.stacked} key="quality"><strong>{qualities[item.quality] ?? item.quality}</strong>
            <span>{item.coverage.observed} de {item.coverage.total}</span>{item.explanation && <span>{item.explanation}</span>}</div>,
          <div className={styles.stacked} key="date">{item.fecha_desde && <span>Desde {item.fecha_desde}</span>}
            {item.fecha_hasta && <span>Hasta {item.fecha_hasta}</span>}<span>Corte {item.fecha_corte}</span></div>,
        ] }))} />}
    </> : <p>Tu perfil necesita permiso de lectura de inventario para consultar indicadores.</p>}
  </section>
}

function CashFlow({ ranch, scopePath }: { ranch: Ranch; scopePath: string }) {
  const [dates, setDates] = useState(emptyDates)
  const [applied, setApplied] = useState<Dates>()
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const resource = useResource<CashReport>(applied ? `${scopePath}/reports/cash/?${datesQuery(applied)}` : undefined, revision)
  const report = resource.result?.data
  return <section className={`${ui.panel} ${styles.filters}`}>
    <h2>Flujo de caja · {ranch.name}</h2>
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault()
      const issue = dateRangeError(dates)
      setError(issue)
      if (issue) return
      setApplied(dates)
      setRevision((value) => value + 1)
    }}>
      <DateFields dates={dates} setDates={setDates} required />
      <button>Consultar flujo de caja</button>
    </form>
    {error && <p role="alert">{error}</p>}
    <ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {report && <><p>{report.fecha_desde} a {report.fecha_hasta} · importes en {report.moneda}</p>
      <dl className={styles.facts}>{Object.entries({
        'Saldo de caja': report.saldo_caja_mxn, 'Cobros confirmados': report.cobros_confirmados_mxn,
        'Pagos operativos confirmados': report.pagos_operativos_confirmados_mxn, 'Pagos de inversión confirmados': report.pagos_inversion_confirmados_mxn,
        'Total de pagos confirmados': report.pagos_confirmados_total_mxn, 'Compromisos por cobrar': report.compromisos_por_cobrar_mxn,
        'Compromisos por pagar': report.compromisos_por_pagar_mxn,
      }).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></>}
  </section>
}

function FeedBudgetReport({ ranch }: { ranch: Ranch }) {
  const [dates, setDates] = useState(emptyDates)
  const [formulaPage, setFormulaPage] = useState(1)
  const [animalPage, setAnimalPage] = useState(1)
  const [formulasRevision, setFormulasRevision] = useState(0)
  const [animalsRevision, setAnimalsRevision] = useState(0)
  const [formula, setFormula] = useState<Formula>()
  const [animals, setAnimals] = useState<Record<string, string>>({})
  const [query, setQuery] = useState('')
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const formulas = useResource<Formula[]>(`/ranches/${ranch.id}/formulas/?page=${formulaPage}&page_size=25`, formulasRevision)
  const candidates = useResource<AnimalData[]>(`/ranches/${ranch.id}/animals/?page=${animalPage}&page_size=25`, animalsRevision)
  const resource = useResource<FeedBudget>(query ? `/ranches/${ranch.id}/reports/feed-budget/?${query}` : undefined, revision)
  const report = resource.result?.data
  return <section className={`${ui.panel} ${styles.filters}`}>
    <h2>Presupuesto alimentario · {ranch.name}</h2>
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault()
      if (!formula || !Object.keys(animals).length) return
      const issue = dateRangeError(dates)
      setError(issue)
      if (issue) return
      const params = datesQuery(dates)
      params.set('formula_id', formula.id)
      params.set('formula_version', String(formula.version))
      params.set('animal_ids', Object.keys(animals).join(','))
      setQuery(String(params))
      setRevision((value) => value + 1)
    }}>
      <DateFields dates={dates} setDates={setDates} required />
      <ResourceState {...formulas} retry={() => setFormulasRevision((value) => value + 1)} />
      {formulas.result && <label>Fórmula y versión
        <select value={formula ? `${formula.id}:${formula.version}` : ''} onChange={(event) =>
          setFormula(formulas.result?.data.find((item) => `${item.id}:${item.version}` === event.target.value))}>
          <option value="">Selecciona una fórmula</option>
          {formulas.result.data.map((item) => <option key={`${item.id}:${item.version}`} value={`${item.id}:${item.version}`}>
            {item.nombre} · versión {item.version} · {item.base}
          </option>)}
        </select>
      </label>}
      <Pager pagination={formulas.result?.meta.pagination} onPage={(page) => { setFormula(undefined); setFormulaPage(page) }} />
      <ResourceState {...candidates} retry={() => setAnimalsRevision((value) => value + 1)} />
      {candidates.result && <fieldset><legend>Animales del cálculo</legend><div className={styles.fields}>
        {candidates.result.data.map((item) => <label key={item.id}><input type="checkbox" checked={Object.hasOwn(animals, item.id)}
          disabled={!Object.hasOwn(animals, item.id) && Object.keys(animals).length >= 100}
          onChange={(event) => {
            const checked = event.target.checked
            setAnimals((current) => {
              const updated = { ...current }
              if (checked) updated[item.id] = animalLabel(item)
              else delete updated[item.id]
              return updated
            })
          }} /> {animalLabel(item)}</label>)}
      </div></fieldset>}
      <Pager pagination={candidates.result?.meta.pagination} onPage={setAnimalPage} />
      <p>{Object.keys(animals).length} animales seleccionados (máximo 100 por consulta).</p>
      {Object.keys(animals).length > 0 && <button type="button" onClick={() => setAnimals({})}>Limpiar selección</button>}
      <button disabled={!formula || Object.keys(animals).length === 0}>Calcular presupuesto</button>
    </form>
    {error && <p role="alert">{error}</p>}
    <ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {report && <><p>{report.presupuesto_estimado_mxn === null ? 'Sin importe estimable' : `${report.presupuesto_estimado_mxn} ${report.moneda}`}
      {' · '}{report.cantidad_animales} animales durante {report.dias_periodo} días</p>
      <p>Base {report.supuestos.base} · {report.supuestos.cantidad_diaria_kg_por_animal ?? '—'} kg diarios por animal · {report.supuestos.costo_estimado_mxn_kg ?? '—'} MXN/kg.</p>
      {report.faltantes.length > 0 && <p>Datos faltantes para calcular el presupuesto: {report.faltantes.join(', ')}.</p>}</>}
  </section>
}
