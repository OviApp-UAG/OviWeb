import { useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { apiSession } from '../../api/browserSession'
import { useResource } from '../../api/useResource'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from './ResourceState'
import styles from './Connected.module.css'

type Resource = 'ingredients' | 'formulas' | 'nutrition-profiles'
type CatalogItem = { id: string; version: number; nombre: string }
const labels: Record<Resource, string> = { ingredients: 'Ingrediente', formulas: 'Fórmula', 'nutrition-profiles': 'Perfil nutricional' }
const minimum = '0.000001'

export function NutritionCommands({ path, permissions, onChanged }: { path: string; permissions: string[]; onChanged: () => void }) {
  const [resource, setResource] = useState<Resource>()
  const canDraft = permissions.includes('nutrition.manage_draft')
  const canProfile = permissions.includes('nutrition.validate')
  if (!canDraft && !canProfile) return null
  return <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="nutrition-commands-title">
    <h2 id="nutrition-commands-title">Gestionar catálogos nutricionales</h2>
    <div className={styles.pager} role="group" aria-label="Catálogo para editar">
      {canDraft && (['ingredients', 'formulas'] as const).map((type) => <button type="button" key={type}
        aria-pressed={resource === type} onClick={() => setResource(type)}>{labels[type]}</button>)}
      {canProfile && <button type="button" aria-pressed={resource === 'nutrition-profiles'}
        onClick={() => setResource('nutrition-profiles')}>{labels['nutrition-profiles']}</button>}
    </div>
    {resource && (resource === 'nutrition-profiles' ? canProfile : canDraft) &&
      <CatalogCommand key={resource} path={path} resource={resource} onChanged={onChanged} />}
  </section>
}

function CatalogCommand({ path, resource, onChanged }: { path: string; resource: Resource; onChanged: () => void }) {
  const [versioning, setVersioning] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<CatalogItem>()
  const [formId, setFormId] = useState(0)
  const pending = useRef(false)
  const attempt = useRef<{ fingerprint: string; id: string }>(undefined)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    pending.current = true; setBusy(true); setError(''); setSaved(undefined)
    try {
      const fields = new FormData(event.currentTarget)
      const base = versioning ? reference(fields, 'versionBase') : undefined
      if (versioning && !base) throw new Error('Selecciona la versión vigente.')
      const body = {
        ...commandFields(resource, fields),
        ...(base && { base_version: base.version, motivo: value(fields, 'motivo') }),
      }
      const endpoint = `${path}${resource}/${base ? `${encodeURIComponent(base.id)}/versions/` : ''}`
      const fingerprint = `${endpoint}:${JSON.stringify(body)}`
      if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, id: crypto.randomUUID() }
      const { data } = await apiSession.request<CatalogItem>(endpoint, { method: 'POST', body: { ...body, operation_id: attempt.current.id } })
      if (!data?.id || !Number.isInteger(data.version)) throw new Error('OviAPI no devolvió la referencia y la versión del registro.')
      setSaved(data); setFormId((id) => id + 1); attempt.current = undefined; onChanged()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el registro.')
    } finally { pending.current = false; setBusy(false) }
  }

  return <>
    {resource !== 'nutrition-profiles' && <label><input type="checkbox" checked={versioning} disabled={busy}
      onChange={(event) => { setVersioning(event.target.checked); setSaved(undefined); setError('') }} /> Crear versión de un registro existente</label>}
    <form key={`${formId}:${versioning}`} onSubmit={(event) => void submit(event)}>
      <fieldset disabled={busy}>
        <legend>{labels[resource]}</legend>
        {versioning && <div className={styles.fields}>
          <CatalogReference path={path} resource={resource} name="versionBase" label="Versión vigente" required />
          <label>Motivo<input name="motivo" minLength={10} maxLength={1000} required /></label>
        </div>}
        {versioning && <p>Captura los datos completos que debe guardar la nueva versión.</p>}
        <div className={styles.fields}><label>Nombre<input name="nombre" minLength={2} maxLength={120} required /></label></div>
        {resource === 'ingredients' ? <IngredientFields /> : resource === 'formulas' ? <FormulaFields path={path} /> : <ProfileFields path={path} />}
        <button className={styles.action} type="submit">{busy ? 'Guardando…' : versioning ? 'Guardar versión' : 'Crear registro'}</button>
      </fieldset>
    </form>
    {error && <p role="alert">{error}</p>}
    {saved && <p role="status">Guardaste {saved.nombre} · versión {saved.version} · referencia {saved.id}.</p>}
  </>
}

function CatalogReference({ path, resource, name, label, required, active }: {
  path: string; resource: Resource; name: string; label: string; required?: boolean; active?: boolean
}) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState<CatalogItem>()
  const result = useResource<CatalogItem[]>(`${path}${resource}/?page=${page}&page_size=25${active ? '&status=ACTIVE' : ''}`, revision)
  const rows = result.result?.data ?? []
  const selectorValue = selected ? `${selected.id}:${selected.version}` : ''
  const hasSelection = rows.some((item) => `${item.id}:${item.version}` === selectorValue)
  return <div>
    <label>{label}<select name={name} value={selectorValue} required={required} onChange={(event) =>
      setSelected(rows.find((item) => `${item.id}:${item.version}` === event.target.value))}>
      <option value="">Selecciona una opción</option>
      {selected && !hasSelection && <option value={selectorValue}>{selected.nombre} · v{selected.version}</option>}
      {rows.map((item) => <option key={`${item.id}:${item.version}`} value={`${item.id}:${item.version}`}>{item.nombre} · v{item.version}</option>)}
    </select></label>
    {(result.loading || result.error) && <ResourceState {...result} retry={() => { setPage(1); setRevision((value) => value + 1) }} />}
    {(result.result?.meta.pagination?.total_pages ?? 0) > 1 && <Pager pagination={result.result?.meta.pagination} onPage={setPage} />}
  </div>
}

function Rows({ title, prefix, atLeastOne, limit, render }: {
  title: string; prefix: string; atLeastOne?: boolean; limit: number; render: (name: string) => ReactNode
}) {
  const [rows, setRows] = useState(atLeastOne ? [1] : [])
  const nextRow = useRef(atLeastOne ? 2 : 1)
  return <fieldset>
    <legend>{title}</legend>
    {rows.map((id) => <div key={id} className={styles.fields}>{render(`${prefix}.${id}`)}
      <button type="button" disabled={atLeastOne && rows.length === 1} onClick={() => setRows(rows.filter((row) => row !== id))}>Quitar fila</button>
    </div>)}
    <button className={styles.action} type="button" disabled={rows.length >= limit} onClick={() => {
      const id = nextRow.current++
      setRows([...rows, id])
    }}>Agregar fila</button>
  </fieldset>
}

function NutrientFields({ name }: { name: string }) {
  return <>
    <label>Código de nutriente<input name={`${name}.nutriente_codigo`} maxLength={40} required /></label>
    <label>Unidad<input name={`${name}.unidad`} maxLength={30} required /></label>
    <label>Base<select name={`${name}.base`} required><option value="TCO">Tal como ofrecido (TCO)</option><option value="DM">Materia seca (DM)</option></select></label>
  </>
}

function IngredientFields() {
  return <>
    <div className={styles.fields}>
      <label>Unidad de compra<input name="unidad_compra" maxLength={30} required /></label>
      <label>Kilos por unidad<input type="number" name="kg_por_unidad" min={minimum} step={minimum} required /></label>
      <label>Precio por kg TCO (MXN)<input type="number" name="precio_mxn_kg_tco" min="0" step={minimum} /></label>
      <label>Fracción de materia seca (0 a 1)<input type="number" name="fraccion_ms" min="0" max="1" step={minimum} /></label>
      <label>Fuente<input name="fuente" maxLength={1000} required /></label>
      <label>Fecha de la fuente<input type="date" name="fecha_fuente" required /></label>
    </div>
    <Rows title="Análisis de nutrientes" prefix="analysis" limit={50} render={(name) => <>
      <NutrientFields name={name} /><label>Valor<input type="number" name={`${name}.valor`} min="0" step={minimum} required /></label>
    </>} />
  </>
}

function FormulaFields({ path }: { path: string }) {
  return <>
    <div className={styles.fields}>
      <CatalogReference path={path} resource="nutrition-profiles" name="perfil" label="Perfil asociado (opcional)" />
      <label>Cantidad diaria (kg)<input type="number" name="cantidad_diaria_kg" min={minimum} step={minimum} /></label>
      <label>Vigencia desde<input type="date" name="vigencia_desde" /></label>
      <label>Vigencia hasta<input type="date" name="vigencia_hasta" /></label>
    </div>
    <p>Usa fracciones de la fórmula tal como se ofrece. Todas las fracciones deben sumar 1.</p>
    <Rows title="Composición" prefix="ingredients" atLeastOne limit={100} render={(name) => <>
      <CatalogReference path={path} resource="ingredients" name={`${name}.ingredient`} label="Ingrediente activo" required active />
      <label>Fracción (0 a 1)<input type="number" name={`${name}.fraccion`} min={minimum} max="1" step={minimum} required /></label>
    </>} />
  </>
}

function ProfileFields({ path }: { path: string }) {
  return <>
    <p>Se requiere acreditación profesional vigente en este rancho.</p>
    <div className={styles.fields}>
      <label>Especie<input name="especie" maxLength={40} required /></label>
      <label>Categoría<input name="categoria" maxLength={40} required /></label>
      <label>Situación fisiológica<input name="situacion_fisiologica" maxLength={80} required /></label>
      <label>Fuente<input name="fuente" maxLength={1000} required /></label>
      <label>Vigencia desde<input type="date" name="vigencia_desde" required /></label>
    </div>
    <Rows title="Límites nutricionales" prefix="limits" atLeastOne limit={50} render={(name) => <>
      <NutrientFields name={name} />
      <label>Mínimo<input type="number" name={`${name}.minimo`} min="0" step={minimum} /></label>
      <label>Máximo<input type="number" name={`${name}.maximo`} min="0" step={minimum} /></label>
    </>} />
    <Rows title="Restricciones por ingrediente" prefix="restrictions" limit={100} render={(name) => <>
      <CatalogReference path={path} resource="ingredients" name={`${name}.ingredient`} label="Ingrediente" required />
      <label>Fracción mínima (0 a 1)<input type="number" name={`${name}.minimo_fraccion`} min="0" max="1" step={minimum} /></label>
      <label>Fracción máxima (0 a 1)<input type="number" name={`${name}.maximo_fraccion`} min="0" max="1" step={minimum} /></label>
    </>} />
  </>
}

function value(form: FormData, field: string) {
  return String(form.get(field) ?? '').trim()
}

function numeric(form: FormData, field: string) {
  const input = value(form, field)
  return input === '' ? undefined : Number(input)
}

function reference(form: FormData, field: string) {
  const [id, version] = value(form, field).split(':')
  return id && version ? { id, version: Number(version) } : undefined
}

function ingredient(form: FormData, prefix: string) {
  const selected = reference(form, `${prefix}.ingredient`)
  if (!selected) throw new Error('Completa la selección de ingredientes.')
  return selected
}

function rowNames(form: FormData, prefix: string) {
  return Array.from(new Set(Array.from(form.keys())
    .filter((name) => name.startsWith(`${prefix}.`))
    .map((name) => name.split('.').slice(0, 2).join('.'))))
}

function nutrient(form: FormData, prefix: string) {
  return { nutriente_codigo: value(form, `${prefix}.nutriente_codigo`), unidad: value(form, `${prefix}.unidad`), base: value(form, `${prefix}.base`) }
}

function limits(form: FormData, low: string, high: string) {
  const minimumValue = numeric(form, low)
  const maximumValue = numeric(form, high)
  if ((minimumValue === undefined && maximumValue === undefined) ||
      (minimumValue !== undefined && maximumValue !== undefined && minimumValue > maximumValue)) {
    throw new Error('Cada límite necesita un mínimo o un máximo, en orden ascendente si hay ambos.')
  }
  return [minimumValue, maximumValue] as const
}

function commandFields(resource: Resource, form: FormData) {
  const nombre = value(form, 'nombre')
  if (resource === 'ingredients') {
    const analysis = rowNames(form, 'analysis').map((name) => ({ ...nutrient(form, name), valor: numeric(form, `${name}.valor`) }))
    return { nombre, unidad_compra: value(form, 'unidad_compra'), kg_por_unidad: numeric(form, 'kg_por_unidad'),
      precio_mxn_kg_tco: numeric(form, 'precio_mxn_kg_tco'), fraccion_ms: numeric(form, 'fraccion_ms'),
      fuente: value(form, 'fuente'), fecha_fuente: value(form, 'fecha_fuente'), analisis: analysis.length > 0 ? analysis : undefined }
  }
  if (resource === 'formulas') {
    const profile = reference(form, 'perfil')
    return { nombre, base: 'TCO', perfil_id: profile?.id, perfil_version: profile?.version,
      cantidad_diaria_kg: numeric(form, 'cantidad_diaria_kg'),
      vigencia_desde: value(form, 'vigencia_desde') || undefined, vigencia_hasta: value(form, 'vigencia_hasta') || undefined,
      ingredientes: rowNames(form, 'ingredients').map((name) => {
        const { id, version } = ingredient(form, name)
        return { ingrediente_id: id, version, fraccion: numeric(form, `${name}.fraccion`) }
      }) }
  }
  return {
    nombre, especie: value(form, 'especie'), categoria: value(form, 'categoria'),
    situacion_fisiologica: value(form, 'situacion_fisiologica'), fuente: value(form, 'fuente'), vigencia_desde: value(form, 'vigencia_desde'),
    limites: rowNames(form, 'limits').map((name) => {
      const [minimo, maximo] = limits(form, `${name}.minimo`, `${name}.maximo`)
      return { ...nutrient(form, name), minimo, maximo }
    }),
    restricciones_ingredientes: rowNames(form, 'restrictions').map((name) => {
      const [minimo_fraccion, maximo_fraccion] = limits(form, `${name}.minimo_fraccion`, `${name}.maximo_fraccion`)
      return { ingrediente_id: ingredient(form, name).id, minimo_fraccion, maximo_fraccion }
    }),
  }
}
