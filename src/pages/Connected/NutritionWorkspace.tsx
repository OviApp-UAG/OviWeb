import { useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from './ResourceState'
import { NutritionCommands } from './NutritionCommands'
import { DataNavigation } from './DataNavigation'
import styles from './Connected.module.css'

type Version = { id: string; version: number; nombre: string; status?: string; activo?: boolean }
type Formula = Version & { base: string; ingredientes: { ingrediente_id: string; nombre?: string; version: number; fraccion: string | number }[] }
type Limit = { nutriente_codigo: string; base: string; unidad: string; valor?: number | string | null; resultado?: string }
type FormulaResult = { resultado?: string; motivo?: string; limites?: Limit[] }
type Evaluation = FormulaResult & { id: string; actual?: FormulaResult; propuesta?: FormulaResult;
  diferencia_costo_mxn_kg_tco?: string | number | null }
const keyFor = ({ id, version }: Version) => `${id}:${version}`
const ingredientName = (item: Formula['ingredientes'][number], index: number) => item.nombre || `Ingrediente ${index + 1} (nombre no disponible)`
const percentage = new Intl.NumberFormat('es-MX', { style: 'percent', maximumFractionDigits: 4 })
const nutritionStates: Record<string, string> = { DRAFT: 'Borrador', ACTIVE: 'Activo', INACTIVE: 'Inactivo', SUPERSEDED: 'Reemplazado' }
const evaluationStates: Record<string, string> = { MEETS: 'Cumple los valores del perfil', BELOW_MIN: 'Por debajo del mínimo', ABOVE_MAX: 'Por arriba del máximo', UNKNOWN: 'Sin datos suficientes', DOES_NOT_MEET: 'Fuera de los valores del perfil', NOT_EVALUABLE: 'No se puede evaluar' }
const evaluationReasons: Record<string, string> = { PROFILE_OUTSIDE_VALIDITY: 'El perfil está fuera de su periodo de vigencia' }

export function NutritionWorkspace() {
  const session = useSession()
  const [ranchId, setRanchId] = useState<string>()
  if (session.phase !== 'authenticated') return null
  const ranches = session.user?.memberships.filter((item) => item.scope_type === 'RANCH' &&
    Array.isArray(item.permissions) && item.permissions.includes('nutrition.read')) ?? []
  const active = ranches.find(({ scope_id }) => scope_id === (ranchId ?? (ranches.length === 1 ? ranches[0].scope_id : '')))
  return <main id="datos" className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Nutrición</h1><p>Consulta ingredientes, perfiles y versiones de fórmulas en tus ranchos autorizados.</p></div></header>
    <DataNavigation view="nutrition" />
    {ranches.length > 0 ? <div className={styles.fields}><label>Rancho<select value={active?.scope_id ?? ''} onChange={(event) => setRanchId(event.target.value)}>
      <option value="">Selecciona un rancho</option>{ranches.map((ranch) =>
        <option value={ranch.scope_id} key={ranch.scope_id}>{ranch.scope_name}</option>)}</select></label></div> :
      <p>No tienes un vínculo directo con permiso de nutrición.</p>}
    {active && <NutritionRanch key={`${session.user?.id}:${session.generation}:${active.scope_id}`} path={`/ranches/${encodeURIComponent(active.scope_id)}/`}
      permissions={active.permissions} />}
  </main>
}

function NutritionRanch({ path, permissions }: { path: string; permissions: string[] }) {
  const [view, setView] = useState<'formulas' | 'ingredients' | 'nutrition-profiles'>('formulas')
  const [revision, setRevision] = useState(0)
  return <>
    <div className={ui.tabs} role="group" aria-label="Catálogos nutricionales">
      {(['formulas', 'ingredients', 'nutrition-profiles'] as const).map((item) =>
        <button key={item} type="button" aria-pressed={view === item} onClick={() => setView(item)}>
          {{ formulas: 'Fórmulas', ingredients: 'Ingredientes', 'nutrition-profiles': 'Perfiles' }[item]}
        </button>)}
    </div>
    <NutritionVersions key={`${view}:${revision}`} path={path} view={view} />
    <NutritionCommands path={path} permissions={permissions} onChanged={() => setRevision((value) => value + 1)} />
  </>
}

function NutritionVersions({ path, view }: { path: string; view: 'formulas' | 'ingredients' | 'nutrition-profiles' }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState<Version>()
  const list = useResource<Version[]>(`${path}${view}/?page=${page}&page_size=25`, revision)
  return <><ResourceState {...list} retry={() => setRevision((value) => value + 1)} />
    {list.result && <><RanchTable label="Versiones disponibles" columns={['Nombre', 'Versión', 'Estado', 'Consulta']}
      rows={list.result.data.map((item) => ({ id: keyFor(item), cells: [item.nombre, item.version,
        item.status ? nutritionStates[item.status] ?? '—' : (item.activo ? 'Activo' : 'Inactivo'), view === 'formulas' ?
          <button key="see" type="button" className={ui.textAction} onClick={() => setSelected(item)}>Consultar fórmula</button> : '—'] }))} />
      <Pager pagination={list.result.meta.pagination} onPage={(next) => { setSelected(undefined); setPage(next) }} /></>}
    {selected && <FormulaDetails key={keyFor(selected)} path={path} formula={selected} />}
  </>
}

function FormulaDetails({ path, formula }: { path: string; formula: Version }) {
  const [profile, setProfile] = useState('')
  const [profilePage, setProfilePage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [compare, setCompare] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [fraction, setFraction] = useState('')
  const [ingredientPage, setIngredientPage] = useState(1)
  const [result, setResult] = useState<Evaluation>()
  const attempt = useRef({ key: '', id: '' })
  const pending = useRef(false)
  const detail = useResource<Formula>(`${path}formulas/${encodeURIComponent(formula.id)}/?version=${formula.version}`, revision)
  const profiles = useResource<Version[]>(`${path}nutrition-profiles/?page=${profilePage}&page_size=25`, revision)
  const ingredients = useResource<Version[]>(compare ? `${path}ingredients/?page=${ingredientPage}&page_size=25&status=ACTIVE` : undefined, revision)
  const selected = profiles.result?.data.find((item) => keyFor(item) === profile)
  const source = detail.result?.data.ingredientes.find((item) => `${item.ingrediente_id}:${item.version}` === from)
  const target = ingredients.result?.data.find((item) => keyFor(item) === to)
  const ready = selected && detail.result && (!compare || (source && target && source.ingrediente_id !== target.id &&
    Number(fraction) > 0 && Number(fraction) <= Number(source.fraccion)))

  async function evaluate() {
    if (pending.current || !ready || !selected) return
    pending.current = true; setBusy(true); setResult(undefined); setError('')
    const substitutions = compare && source && target ? [{ ingrediente_origen_id: source.ingrediente_id, version_origen: source.version,
      ingrediente_destino_id: target.id, version_destino: target.version, fraccion: Number(fraction) }] : undefined
    const key = JSON.stringify([profile, substitutions])
    if (attempt.current.key !== key) attempt.current = { key, id: crypto.randomUUID() }
    try {
      const { data } = await apiSession.request<Evaluation>(`${path}formula-evaluations/`, { method: 'POST', body: {
        operation_id: attempt.current.id, formula_id: formula.id, formula_version: formula.version,
        perfil_id: selected.id, perfil_version: selected.version, sustituciones: substitutions,
      } })
      setResult(data); attempt.current = { key: '', id: '' }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo evaluar la fórmula.') }
    finally { pending.current = false; setBusy(false) }
  }

  return <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="formula-detail-title">
    <h2 id="formula-detail-title">{formula.nombre} · Versión {formula.version}</h2>
    <ResourceState {...detail} retry={() => setRevision((value) => value + 1)} />
    {detail.result && <RanchTable label="Composición de fórmula" columns={['Ingrediente', 'Versión', 'Proporción']}
      rows={detail.result.data.ingredientes.map((item, index) => ({ id: `${item.ingrediente_id}:${item.version}`, cells: [ingredientName(item, index), item.version, percentage.format(Number(item.fraccion))] }))} />}
    <ResourceState {...profiles} retry={() => setRevision((value) => value + 1)} />
    {profiles.result && <><div className={styles.fields}><label>Perfil para evaluar<select value={profile} disabled={busy}
      onChange={(event) => { setProfile(event.target.value); setResult(undefined) }}>
      <option value="">Selecciona un perfil</option>{profiles.result.data.map((item) =>
        <option value={keyFor(item)} key={keyFor(item)}>{item.nombre} · v{item.version}</option>)}</select></label>
      <label><input type="checkbox" checked={compare} disabled={busy} onChange={(event) => {
        setCompare(event.target.checked); setResult(undefined)
      }} /> Comparar sustitución</label>
      <button type="button" disabled={busy || !ready} onClick={() => void evaluate()}>{busy ? 'Evaluando…' : 'Evaluar fórmula'}</button></div>
      <Pager pagination={profiles.result.meta.pagination} onPage={(page) => { if (!busy) { setProfile(''); setResult(undefined); setProfilePage(page) } }} />
    </>}
    {compare && <>
      <ResourceState {...ingredients} retry={() => setRevision((value) => value + 1)} />
      <fieldset className={styles.fields} disabled={busy} onChange={() => setResult(undefined)}><legend>Sustitución de ingrediente</legend>
        <label>Ingrediente de origen<select value={from} onChange={(event) => setFrom(event.target.value)}>
          <option value="">Selecciona un ingrediente de la fórmula</option>{detail.result?.data.ingredientes.map((item, index) => {
            const key = `${item.ingrediente_id}:${item.version}`
            return <option value={key} key={key}>{ingredientName(item, index)} · {percentage.format(Number(item.fraccion))}</option>
          })}</select></label>
        <label>Ingrediente sustituto<select value={to} onChange={(event) => setTo(event.target.value)}>
          <option value="">Selecciona un ingrediente activo</option>{ingredients.result?.data.map((item) =>
            <option value={keyFor(item)} key={keyFor(item)}>{item.nombre} · v{item.version}</option>)}</select></label>
        <label>Fracción a sustituir<input type="number" min="0.000001" max={source?.fraccion ?? 1} step="0.000001"
          value={fraction} onChange={(event) => setFraction(event.target.value)} /></label>
        <small>Ejemplo: 0.25 equivale al 25 % de la fórmula.</small>
        <Pager pagination={ingredients.result?.meta.pagination} onPage={(page) => { setTo(''); setIngredientPage(page) }} />
      </fieldset>
    </>}
    {error && <p role="alert">{error}</p>}
    {result && <><p role="status">Evaluación de la fórmula lista.</p>
      <EvaluationResult label={result.propuesta ? 'Fórmula actual' : 'Evaluación'} value={result.actual ?? result} />
      {result.propuesta && <EvaluationResult label="Sustitución propuesta" value={result.propuesta} />}
      {result.diferencia_costo_mxn_kg_tco != null && <p>Diferencia de costo por kg (MXN) {result.diferencia_costo_mxn_kg_tco}</p>}
    </>}
  </section>
}

function EvaluationResult({ label, value }: { label: string; value: FormulaResult }) {
  return <section><h3>{label}</h3><p>{evaluationStates[value.resultado ?? ''] ?? '—'}</p>
    {value.motivo && evaluationReasons[value.motivo] && <p>{evaluationReasons[value.motivo]}</p>}
    {value.limites?.length ? <RanchTable label={label} columns={['Nutriente', 'Base', 'Unidad', 'Valor', 'Resultado']}
      rows={value.limites.map((item, index) => ({ id: `${item.nutriente_codigo}:${index}`,
        cells: [item.nutriente_codigo, item.base === 'DM' ? 'Materia seca' : item.base, item.unidad, item.valor ?? '—', evaluationStates[item.resultado ?? ''] ?? '—'] }))} /> : null}
  </section>
}
