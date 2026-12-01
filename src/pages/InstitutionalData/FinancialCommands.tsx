import { useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from '../Connected/ResourceState'
import styles from './InstitutionalData.module.css'

type Command = Record<string, unknown>
type Entry = { id: string; ranch_id: string; version: number; fecha_hecho: string; descripcion: string;
  outstanding_amount_mxn: string; adjusts_entry_id: string | null }
type Period = { id: string; periodo: string; status: string; version: number;
  entries?: { entry_id: string; descripcion: string }[]; missing_items: { entry_id: string }[];
  pending_commitments: { entry_id: string; descripcion?: string; outstanding_amount_mxn: string }[] }
const categories = {
  INCOME: { ANIMAL_SALE: 'Venta de animales', PRODUCT_SALE: 'Venta de productos', SERVICES: 'Servicios', SUPPORT: 'Apoyo', OTHER_INCOME: 'Otros ingresos' },
  EXPENSE: { FEED: 'Alimentación', ANIMAL_PURCHASE: 'Compra de animales', MEDICINE_HEALTH: 'Medicamentos y sanidad',
    LABOR: 'Mano de obra', TRANSPORT: 'Transporte', MAINTENANCE: 'Mantenimiento', SERVICES: 'Servicios', INVESTMENT_EQUIPMENT: 'Inversión y equipo' },
} as const
const periodStates: Record<string, string> = { OPEN: 'Abierto', PREPARED: 'Preparado', CLOSED: 'Cerrado' }
const uuidPattern = '[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-4[a-fA-F0-9]{3}-[89abAB][a-fA-F0-9]{3}-[a-fA-F0-9]{12}'
const value = (data: FormData, name: string) => String(data.get(name) ?? '').trim()

function optionalFields(data: FormData, names: string[]) {
  return Object.fromEntries(names.flatMap((name) => {
    const field = value(data, name)
    return field ? [[name, field]] : []
  }))
}

function OperationForm({ path, action, build, children, onSaved, refresh, reauthenticate }: {
  path: string | ((fields: FormData) => string); action: string; build: (fields: FormData) => Command; children: ReactNode;
  onSaved: () => void; refresh?: () => void; reauthenticate?: boolean
}) {
  const attempt = useRef<{ path: string; body: Command } | undefined>(undefined)
  const inFlight = useRef(false)
  const [phase, setPhase] = useState<'ready' | 'busy' | 'retry' | 'stale'>('ready')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || phase === 'stale' || saved) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const password = form.elements.namedItem('password')
    const secret = password instanceof HTMLInputElement ? password.value : ''
    if (password instanceof HTMLInputElement) password.value = ''
    inFlight.current = true
    setPhase('busy'); setSaved(false); setError('')
    let sent = false
    try {
      const command = attempt.current ?? {
        path: typeof path === 'string' ? path : path(fields), body: { ...build(fields), operation_id: crypto.randomUUID() },
      }
      if (reauthenticate) await apiSession.reauthenticate(secret)
      attempt.current = command
      sent = true
      const result = await apiSession.request<unknown>(command.path, { method: 'POST', body: command.body })
      const receipt = (result.meta as { receipt?: { status?: string; operation_id?: string } }).receipt
      if (receipt?.status !== 'CONFIRMED' || receipt.operation_id !== command.body.operation_id) {
        throw new ApiError(502, 'No se pudo comprobar el acuse de la operación.')
      }
      attempt.current = undefined
      setPhase('ready'); setSaved(true); onSaved()
    } catch (cause) {
      const alreadyUncertain = !sent && Boolean(attempt.current)
      const uncertain = sent && cause instanceof ApiError && (cause.status === 0 || cause.status >= 500)
      const stale = sent && cause instanceof ApiError && cause.status === 409 && Boolean(refresh)
      if (!uncertain && !alreadyUncertain) attempt.current = undefined
      setPhase(uncertain || alreadyUncertain ? 'retry' : stale ? 'stale' : 'ready')
      setError(cause instanceof Error ? cause.message : 'No se pudo registrar la operación financiera.')
    } finally { inFlight.current = false }
  }

  return <form className={styles.form} onSubmit={(event) => void submit(event)} onInvalid={(event) => {
    if (event.target instanceof HTMLElement) {
      const advanced = event.target.closest('details')
      if (advanced) advanced.open = true
    }
  }}>
    <fieldset className={styles.stacked} disabled={phase !== 'ready' || saved}>{children}</fieldset>
    {reauthenticate && !saved && <label>Confirma tu contraseña<input name="password" type="password"
      autoComplete="current-password" required disabled={phase === 'busy' || phase === 'stale'} /></label>}
    {error && <p role="alert">{error}</p>}
    {saved ? <button type="button" onClick={() => setSaved(false)}>Preparar otra operación</button> :
      phase === 'stale' ? <button type="button" onClick={() => { setPhase('ready'); setError(''); refresh?.() }}>Actualizar datos</button> :
      <button type="submit" disabled={phase === 'busy'}>{phase === 'busy' ? 'Guardando…' : phase === 'retry' ? 'Reintentar la misma operación' : action}</button>}
  </form>
}

export function FinancialCommands({ ranchId, permissions, onChanged }: {
  ranchId: string; permissions: ReadonlySet<string>; onChanged?: () => void
}) {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const link = session.user?.memberships.find((item) => item.scope_type === 'RANCH' && item.scope_id === ranchId &&
    item.profile === 'OWNER' && Array.isArray(item.permissions))
  if (!link) return null
  const granted = new Set(link.permissions.filter((code) => permissions.has(code)))
  if (!granted.has('finance.capture') && !granted.has('finance.close')) return null
  return <FinancialWorkspace key={`${session.user?.id}:${session.generation}:${ranchId}`} ranchId={ranchId} permissions={granted} onChanged={onChanged} />
}

function FinancialWorkspace({ ranchId, permissions, onChanged }: {
  ranchId: string; permissions: ReadonlySet<string>; onChanged?: () => void
}) {
  const [workspace, setWorkspace] = useState<'entries' | 'periods'>('entries')
  const [revision, setRevision] = useState(0)
  const [message, setMessage] = useState('')
  const canRead = permissions.has('finance.view')
  const canCapture = permissions.has('finance.capture')
  const canClose = permissions.has('finance.close')
  const base = `/ranches/${encodeURIComponent(ranchId)}/`
  const reload = () => setRevision((current) => current + 1)
  const saved = () => { setMessage('Operación registrada.'); reload(); onChanged?.() }
  return <section className={`${ui.panel} ${styles.filters}`} aria-labelledby="financial-commands-title">
    <h2 id="financial-commands-title">Operaciones financieras</h2>
    {message && <p role="status">{message}</p>}
    <div className={ui.tabs} role="group" aria-label="Operaciones financieras">
      <button type="button" aria-pressed={workspace === 'entries'} onClick={() => { setWorkspace('entries'); setMessage('') }}>Asientos y pagos</button>
      <button type="button" aria-pressed={workspace === 'periods'} onClick={() => { setWorkspace('periods'); setMessage('') }}>Periodos</button>
    </div>
    {workspace === 'entries' && canCapture && <>
      <EntryForm path={`${base}financial-entries/`} onSaved={saved} />
      {canRead ? <EntryCommands path={`${base}financial-entries/`} ranchId={ranchId} revision={revision} saved={saved} refresh={reload}
        canAdjust={canClose || permissions.has('finance.authorize')} /> : <ReferencePayment path={`${base}financial-entries/`} onSaved={saved} />}
    </>}
    {workspace === 'periods' && <>
      {canCapture && <OperationForm path={`${base}financial-periods/`} action="Crear periodo" onSaved={saved}
        build={(data) => ({ periodo: value(data, 'periodo') })}>
        <label>Mes del nuevo periodo<input name="periodo" type="month" required /></label>
      </OperationForm>}
      {canRead && <PeriodCommands path={`${base}financial-periods/`} revision={revision} canClose={canClose}
        canPrepare={canCapture} saved={saved} refresh={reload} />}
    </>}
  </section>
}

function EntryForm({ path, onSaved }: { path: string; onSaved: () => void }) {
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>('INCOME')
  const [category, setCategory] = useState('')
  const [paid, setPaid] = useState(false)
  const [allocation, setAllocation] = useState<'' | 'DIRECT' | 'ANIMAL_DAY'>('')
  const [rows, setRows] = useState<number[]>([1])
  const next = useRef(2)
  return <section className={styles.stacked}>
    <h3>Nuevo asiento</h3>
    <OperationForm path={path} action="Registrar asiento" onSaved={onSaved} build={(data) => ({
      fecha_hecho: value(data, 'fecha_hecho'), tipo: type, categoria_codigo: value(data, 'categoria_codigo'),
      descripcion: value(data, 'descripcion'), importe_mxn: Number(value(data, 'importe_mxn')),
      estado_pago: paid ? 'PAID' : 'PENDING', ...optionalFields(data, ['fecha_pago', 'animal_id', 'lote_id', 'movement_id', 'productive_fact_id', 'comprobante_id']),
      ...(data.has('is_proposal') ? { is_proposal: true } : {}),
      ...(value(data, 'nombre') ? { contraparte: { nombre: value(data, 'nombre'), ...optionalFields(data, ['referencia', 'contacto']) } } : {}),
      ...(type === 'EXPENSE' && allocation ? { reparto: { criterio: allocation, miembros: rows.map((row) => {
        const field = allocation === 'ANIMAL_DAY' || value(data, `target-${row}`) === 'animal_id' ? 'animal_id' : 'lote_id'
        const basis = allocation === 'DIRECT' ? 'importe_mxn' : 'animal_dias'
        return { [field]: value(data, `reference-${row}`), [basis]: Number(value(data, `basis-${row}`)) }
      }) } } : {}),
    })}>
      <div className={styles.fields}>
        <label>Tipo<select value={type} onChange={(event) => {
          setType(event.target.value === 'EXPENSE' ? 'EXPENSE' : 'INCOME'); setCategory('')
        }}>
          <option value="INCOME">Ingreso</option><option value="EXPENSE">Egreso</option></select></label>
        <label>Categoría<select name="categoria_codigo" required value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="" disabled>Selecciona una categoría</option>{Object.entries(categories[type]).map(([code, label]) =>
            <option key={code} value={code}>{label}</option>)}</select></label>
        <label>Fecha del hecho<input name="fecha_hecho" type="date" required /></label>
        <label>Importe (MXN)<input name="importe_mxn" type="number" min="0.01" max="9999999999.99" step="0.01" required /></label>
        <label>Estado del pago<select value={paid ? 'PAID' : 'PENDING'} onChange={(event) => setPaid(event.target.value === 'PAID')}>
          <option value="PENDING">Pendiente</option><option value="PAID">Pagado</option></select></label>
        {paid && <label>Fecha del pago<input name="fecha_pago" type="date" required /></label>}
      </div>
      {category === 'ANIMAL_SALE' && !paid && <label><input type="checkbox" name="is_proposal" /> Registrar como propuesta de venta vinculada a un movimiento</label>}
      <label>Descripción<textarea name="descripcion" maxLength={1000} required rows={2} /></label>
      <details><summary>Contraparte y referencias</summary><div className={styles.fields}>
        <label>Nombre de contraparte<input name="nombre" minLength={2} maxLength={120} /></label>
        <label>Referencia de contraparte<input name="referencia" maxLength={120} /></label>
        <label>Contacto de contraparte<input name="contacto" maxLength={254} /></label>
        {Object.entries({ animal_id: 'Animal', lote_id: 'Lote', movement_id: 'Movimiento', productive_fact_id: 'Hecho productivo', comprobante_id: 'Comprobante' })
          .map(([id, label]) => <label key={id}>{label}<input name={id} pattern={uuidPattern} /></label>)}
      </div></details>
      {type === 'EXPENSE' && <label>Reparto del egreso<select value={allocation} onChange={(event) =>
        setAllocation(event.target.value as typeof allocation)}>
        <option value="">Sin reparto</option><option value="DIRECT">Importe directo</option><option value="ANIMAL_DAY">Animal-día</option>
      </select></label>}
      {type === 'EXPENSE' && allocation && <div className={styles.stacked}>
        {rows.map((row) => <div className={styles.fields} key={`${allocation}:${row}`}>
          {allocation === 'DIRECT' && <label>Destino<select name={`target-${row}`}><option value="animal_id">Animal</option>
            <option value="lote_id">Lote</option></select></label>}
          <label>Referencia {allocation === 'ANIMAL_DAY' ? 'del animal' : 'del destino'}<input name={`reference-${row}`} required pattern={uuidPattern} /></label>
          <label>{allocation === 'DIRECT' ? 'Importe (MXN)' : 'Animal-días'}<input name={`basis-${row}`} type="number" min="0"
            step={allocation === 'DIRECT' ? '0.01' : '1'} required /></label>
          <button type="button" disabled={rows.length === 1} onClick={() => setRows((current) => current.filter((id) => id !== row))}>Quitar destino</button>
        </div>)}
        <button type="button" disabled={rows.length >= 5000} onClick={() => setRows([...rows, next.current++])}>Añadir destino</button>
      </div>}
    </OperationForm>
  </section>
}

function payment(data: FormData) {
  return { fecha_pago: value(data, 'fecha_pago'), importe_mxn: Number(value(data, 'importe_mxn')),
    ...optionalFields(data, ['comprobante_id']) }
}

function PaymentFields({ max }: { max?: string }) {
  return <div className={styles.fields}>
    <label>Fecha de pago<input name="fecha_pago" type="date" required /></label>
    <label>Importe (MXN)<input name="importe_mxn" type="number" min="0.01" max={max ?? '9999999999.99'} step="0.01" required /></label>
    <details><summary>Vincular un comprobante</summary><label>Referencia del comprobante<input name="comprobante_id" pattern={uuidPattern} /></label></details>
  </div>
}

function ReferencePayment({ path, onSaved }: { path: string; onSaved: () => void }) {
  return <details className={styles.stacked}>
    <summary>Registrar un pago con una referencia</summary>
    <OperationForm path={(data) => `${path}${encodeURIComponent(value(data, 'entry_id'))}/payments/`}
      action="Registrar pago" onSaved={onSaved} build={payment}>
      <label>Referencia del asiento<input name="entry_id" required pattern={uuidPattern} /></label>
      <PaymentFields />
    </OperationForm>
  </details>
}

function EntryCommands({ path, ranchId, revision, saved, refresh, canAdjust }: {
  path: string; ranchId: string; revision: number; saved: () => void; refresh: () => void; canAdjust: boolean
}) {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState('')
  const [action, setAction] = useState<'payment' | 'adjustment'>('payment')
  const resource = useResource<Entry[]>(`${path}?page=${page}&page_size=25`, revision)
  const entries = resource.result?.data.filter((entry) => entry.ranch_id === ranchId) ?? []
  const entry = entries.find(({ id }) => id === selected)
  const hasBalance = Number(entry?.outstanding_amount_mxn) > 0
  const canAdjustEntry = Boolean(entry && canAdjust && !entry.adjusts_entry_id)
  const currentAction = canAdjustEntry && (action === 'adjustment' || !hasBalance) ? 'adjustment' : 'payment'
  const entryPath = entry ? `${path}${encodeURIComponent(entry.id)}/` : ''
  return <section className={styles.stacked}>
    <h3>Pagos y ajustes</h3>
    <ResourceState {...resource} retry={refresh} />
    {resource.result && <><label>Asiento<select value={entry ? selected : ''} onChange={(event) => {
      setSelected(event.target.value); setAction('payment')
    }}><option value="">Selecciona un asiento</option>{entries.map((item) => <option key={item.id} value={item.id}>
      {item.fecha_hecho} · {item.descripcion} · {item.outstanding_amount_mxn} MXN pendientes
    </option>)}</select></label>
      <Pager pagination={resource.result.meta.pagination} onPage={(next) => { setSelected(''); setPage(next) }} />
    </>}
    {entry && hasBalance && canAdjustEntry && <label>Acción<select value={currentAction} onChange={(event) =>
      setAction(event.target.value === 'adjustment' ? 'adjustment' : 'payment')}>
      <option value="payment">Registrar pago</option><option value="adjustment">Crear ajuste compensatorio</option>
    </select></label>}
    {entry && currentAction === 'payment' && hasBalance && <OperationForm key={`${entry.id}:payment`}
      path={`${entryPath}payments/`} action="Registrar pago" onSaved={saved} refresh={refresh} build={payment}>
      <p>Saldo pendiente {entry.outstanding_amount_mxn} MXN.</p>
      <PaymentFields max={entry.outstanding_amount_mxn} />
    </OperationForm>}
    {entry && currentAction === 'adjustment' && <OperationForm key={`${entry.id}:${entry.version}:adjustment`}
      path={`${entryPath}adjustments/`} action="Registrar ajuste" onSaved={saved} refresh={refresh} build={(data) => ({
        base_version: entry.version, motivo: value(data, 'motivo'),
        ...(value(data, 'importe_mxn') ? { importe_mxn: Number(value(data, 'importe_mxn')) } : {}),
        ...(value(data, 'productive_fact_id') ? { productive_fact_id: value(data, 'productive_fact_id'), productive_fact_annulled: true } : {}),
      })}>
      <p>El ajuste genera un asiento compensatorio en el periodo vigente. El original y sus pagos se conservan.</p>
      <label>Importe (MXN)<input name="importe_mxn" type="number" min="0.005" max="999999999999.9999" step="0.0001" /></label>
      <p>Deja el importe vacío para ajustar el total original.</p>
      <details><summary>Vincular un hecho productivo anulado</summary><label>Referencia del hecho productivo<input name="productive_fact_id" pattern={uuidPattern} /></label></details>
      <Reason />
    </OperationForm>}
    {entry && !hasBalance && !canAdjustEntry && <p>El asiento seleccionado no tiene acciones disponibles.</p>}
  </section>
}

function Reason() {
  return <label>Motivo<textarea name="motivo" minLength={10} maxLength={1000} required rows={3} /></label>
}

function PeriodCommands({ path, revision, canClose, canPrepare, saved, refresh }: {
  path: string; revision: number; canClose: boolean; canPrepare: boolean; saved: () => void; refresh: () => void
}) {
  const [month, setMonth] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState('')
  const [action, setAction] = useState('')
  const params = new URLSearchParams({ page: String(page), page_size: '25' })
  if (month) params.set('periodo', month)
  const resource = useResource<Period[]>(`${path}?${params}`, revision)
  const period = resource.result?.data.find(({ id }) => id === selected)
  const descriptions = new Map(period?.entries?.map(({ entry_id, descripcion }) => [entry_id, descripcion]))
  const options = [
    { code: 'prepare', label: 'Preparar periodo', enabled: canPrepare && (period?.status === 'OPEN' || period?.status === 'PREPARED') },
    { code: 'close', label: 'Cerrar periodo', enabled: canClose && period?.status === 'PREPARED' },
    { code: 'reopen', label: 'Reabrir periodo', enabled: canClose && period?.status === 'CLOSED' },
  ].filter(({ enabled }) => enabled)
  const option = options.find(({ code }) => code === action) ?? options[0]
  return <section className={styles.stacked}>
    <h3>Preparación y cierre</h3>
    <label>Filtrar por mes<input type="month" value={month} onChange={(event) => {
      setMonth(event.target.value); setSelected(''); setPage(1)
    }} /></label>
    <ResourceState {...resource} retry={refresh} />
    {resource.result && <><label>Periodo<select value={period ? selected : ''} onChange={(event) => {
      setSelected(event.target.value); setAction('')
    }}><option value="">Selecciona un periodo</option>{resource.result.data.map((item) => <option key={item.id} value={item.id}>
      {item.periodo} · {periodStates[item.status] ?? item.status}
    </option>)}</select></label>
      <Pager pagination={resource.result.meta.pagination} onPage={(next) => { setSelected(''); setPage(next) }} />
    </>}
    {period && <>
      <p>{period.pending_commitments.length} compromisos con saldo y {period.missing_items.length} asientos sin clasificación para revisar.</p>
      {period.pending_commitments.length > 0 && <details><summary>Compromisos pendientes</summary><ul>
        {period.pending_commitments.map(({ entry_id, descripcion, outstanding_amount_mxn }) => <li key={entry_id}>{descripcion || 'Compromiso pendiente'} · {outstanding_amount_mxn} MXN</li>)}
      </ul></details>}
      {period.missing_items.length > 0 && <details><summary>Asientos sin clasificación</summary><ul>
        {period.missing_items.map(({ entry_id }) => <li key={entry_id}>{descriptions.get(entry_id) || 'Registro sin categoría'}</li>)}
      </ul></details>}
    </>}
    {period && option && <>
      {options.length > 1 && <label>Acción<select value={option.code} onChange={(event) => setAction(event.target.value)}>
        {options.map(({ label, code }) => <option key={code} value={code}>{label}</option>)}
      </select></label>}
      <OperationForm key={`${period.id}:${period.version}:${option.code}`} path={`${path}${encodeURIComponent(period.id)}/${option.code}/`}
        action={option.label} onSaved={saved} refresh={refresh} reauthenticate={option.code !== 'prepare'}
        build={(data) => ({ base_version: period.version, motivo: value(data, 'motivo') })}>
        <Reason />
      </OperationForm>
    </>}
  </section>
}
