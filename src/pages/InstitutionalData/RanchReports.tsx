import { useState } from 'react'
import { useResource } from '../../api/useResource'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { ResourceState } from '../Connected/ResourceState'
import { FinancialRecords } from './FinancialRecords'
import styles from './InstitutionalData.module.css'

type Ranch = { id: string; name: string }
type Dates = { from: string; to: string; cut: string }
const emptyDates = { from: '', to: '', cut: '' }
const qualities: Record<string, string> = { FINAL: 'Definitivo', PROVISIONAL: 'Provisional', NOT_CALCULABLE: 'No calculable' }
const cohortIndicators = new Set(['PRENEZ_POR_CAMPANA', 'PARTO_GESTACION_CONFIRMADA', 'MORTINATALIDAD',
  'MORTALIDAD_PREDESTETE', 'TASA_DESTETE_COHORTE'])
const numeric = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 4 })

type Indicator = {
  codigo: string; nombre: string; formula: string; valor: number | null; unidad: string
  numerador: number | null; denominador: number | null; cohorte_id: string | null; fecha_corte: string
  fecha_desde: string | null; fecha_hasta: string | null; quality: string; explanation: string | null
  coverage: { observed: number; total: number }; definition_version: string; calculation_version: number
}

type CashReport = {
  fecha_desde: string; fecha_hasta: string; moneda: string; saldo_caja_mxn: string;
  cobros_confirmados_mxn: string; pagos_operativos_confirmados_mxn: string; pagos_inversion_confirmados_mxn: string;
  pagos_confirmados_total_mxn: string; compromisos_por_cobrar_mxn: string; compromisos_por_pagar_mxn: string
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

export function RanchReports({ ranch, permissions, scopePath }: {
  ranch: Ranch; permissions: ReadonlySet<string>; scopePath: string
}) {
  const [report, setReport] = useState<'indicators' | 'cash' | 'records'>('indicators')
  const indicators = permissions.has('animal.read')
  const cash = permissions.has('finance.view')
  const active = !cash ? 'indicators' : report === 'indicators' && !indicators ? 'cash' : report
  return <>
    {cash && <div className={ui.tabs} role="group" aria-label="Tipo de reporte">
      {indicators && <button type="button" aria-pressed={active === 'indicators'} onClick={() => setReport('indicators')}>Indicadores</button>}
      <button type="button" aria-pressed={active === 'cash'} onClick={() => setReport('cash')}>Flujo de caja</button>
      <button type="button" aria-pressed={active === 'records'} onClick={() => setReport('records')}>Asientos y periodos</button>
    </div>}
    {active === 'indicators' && indicators && <RanchIndicators ranch={ranch} scopePath={scopePath} />}
    {active === 'cash' && <CashFlow ranch={ranch} scopePath={scopePath} />}
    {active === 'records' && <FinancialRecords ranch={ranch} scopePath={scopePath} />}
  </>
}

export function RanchIndicators({ ranch, scopePath, inRecord = false }: { ranch: Ranch; scopePath: string; inRecord?: boolean }) {
  const [dates, setDates] = useState(emptyDates)
  const [cohort, setCohort] = useState('')
  const [applied, setApplied] = useState<Dates & { cohort: string; visibleCohorts: string[] }>()
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const params = applied && datesQuery(applied)
  if (applied?.cohort) params?.set('cohorte_id', applied.cohort)
  const resource = useResource<Indicator[]>(params ? `${scopePath}/indicators/?${params}` : undefined, revision)
  const samePeriod = applied?.from === dates.from && applied.to === dates.to && applied.cut === dates.cut
  const cohorts = applied?.cohort ? applied.visibleCohorts :
    [...new Set(resource.result?.data.flatMap(({ cohorte_id }) => cohorte_id ? [cohorte_id] : []))]
  const submit = () => {
    const issue = dateRangeError(dates)
    setError(issue)
    if (issue) return
    const selectedCohort = samePeriod && cohorts.includes(cohort) ? cohort : ''
    setCohort(selectedCohort)
    setApplied({ ...dates, cohort: selectedCohort, visibleCohorts: selectedCohort ? cohorts : [] })
    setRevision((value) => value + 1)
  }
  const fields = <>
      <DateFields dates={dates} setDates={setDates} cut />
      {samePeriod && cohorts.length > 0 && <details><summary>Filtrar por grupo de animales</summary>
        <label>Grupo del periodo<select value={cohort} onChange={(event) => setCohort(event.target.value)}>
          <option value="">Todos los grupos</option>
          {cohorts.map((id, index) => <option value={id} key={id}>Cohorte {index + 1} de esta consulta</option>)}
        </select></label>
      </details>}
  </>
  return <section className={`${ui.panel} ${styles.filters}`}>
    <h2>Indicadores · {ranch.name}</h2>
    {inRecord ? <PortalForm action="Consultar indicadores" onSubmit={submit}>{fields}</PortalForm> :
      <form className={styles.form} onSubmit={(event) => { event.preventDefault(); submit() }}>
        {fields}
        <button>Consultar indicadores</button>
      </form>}
    {error && <p role="alert">{error}</p>}
    <ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {resource.result && <RanchTable label="Indicadores del rancho"
      columns={['Indicador y fórmula', 'Resultado', 'Numerador', 'Denominador', 'Cobertura y calidad', 'Periodo y corte']}
      rows={resource.result.data.map((item) => ({ id: `${item.codigo}:${item.cohorte_id ?? ''}`, cells: [
        <div className={styles.stacked} key="indicator"><strong>{item.nombre}</strong><span>{item.formula}</span>
          <small>Definición {item.definition_version} · cálculo {item.calculation_version}</small></div>,
        item.valor == null ? '—' : `${numeric.format(item.valor)} ${item.unidad}`,
        item.numerador == null ? '—' : numeric.format(item.numerador), item.denominador == null ? '—' : numeric.format(item.denominador),
        <div className={styles.stacked} key="quality"><strong>{qualities[item.quality] ?? item.quality}</strong>
          <span>{item.coverage.observed} de {item.coverage.total}</span>{item.explanation && <span>{item.explanation}</span>}</div>,
        <div className={styles.stacked} key="date">{item.fecha_desde && <span>Desde {item.fecha_desde}</span>}
          {item.fecha_hasta && <span>Hasta {item.fecha_hasta}</span>}<span>Corte {item.fecha_corte}</span>
          {item.cohorte_id ? <span>{applied?.cohort ? 'Cohorte seleccionada' : `Cohorte ${cohorts.indexOf(item.cohorte_id) + 1} de esta consulta`}</span> :
            cohortIndicators.has(item.codigo) && <span>Sin cohorte identificada</span>}</div>,
      ] }))} />}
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
