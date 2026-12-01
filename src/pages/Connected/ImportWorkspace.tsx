import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { apiSession } from '../../api/browserSession'
import { useSession } from '../../api/useSession'
import { useResource } from '../../api/useResource'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { Pager, ResourceState } from './ResourceState'
import { RecoveryReference } from './RecoveryReference'
import { DataNavigation } from './DataNavigation'
import styles from './Connected.module.css'

type ImportRecord = { id: string; version: number; status: string; valid_units: number; invalid_units: number; applied_units: number }
type ImportUnit = { id: string; sheet: string; rows: number[]; status: string;
  errors: { field: string; code: string; message: string }[] }
const uuidPattern = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}'
const unitStates: Record<string, string> = { VALID: 'Lista para importar', INVALID: 'Requiere corrección', NEEDS_REVIEW: 'En revisión', APPLIED: 'Importada', SKIPPED_DUPLICATE: 'Duplicada', REJECTED: 'Rechazada' }

export function ImportWorkspace() {
  const session = useSession()
  if (session.phase !== 'authenticated') return null
  const ranches = session.user?.memberships.filter((item) => item.scope_type === 'RANCH' &&
    Array.isArray(item.permissions) && item.permissions.includes('data.import')) ?? []
  return <main id="datos" className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Importar registros</h1><p>Sube tu archivo de Excel y revisa las filas antes de guardarlas en el rancho.</p></div></header>
    <DataNavigation view="imports" />
    {ranches.length ? <ImportRanches key={`${session.user?.id}:${session.generation}`} ranches={ranches} /> : <p>Tu cuenta no tiene ranchos con permiso de importación.</p>}
  </main>
}

function ImportRanches({ ranches }: { ranches: { scope_id: string; scope_name: string }[] }) {
  const [ranchId, setRanchId] = useState(ranches.length === 1 ? ranches[0].scope_id : '')
  return <>
    <div className={styles.fields}><label>Rancho<select value={ranchId} onChange={(event) => setRanchId(event.target.value)}>
      <option value="">Selecciona un rancho</option>
      {ranches.map(({ scope_id, scope_name }) => <option key={scope_id} value={scope_id}>{scope_name}</option>)}
    </select></label></div>
    {ranches.some(({ scope_id }) => scope_id === ranchId) && <RanchImport key={ranchId} base={`/ranches/${encodeURIComponent(ranchId)}/imports/`} />}
  </>
}

function RanchImport({ base }: { base: string }) {
  const [file, setFile] = useState<File>()
  const [reference, setReference] = useState('')
  const [receipt, setReceipt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const uploadId = useRef('')

  async function perform(work: () => Promise<void>) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true); setError('')
    try { await work() } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo completar la importación.') }
    finally { inFlight.current = false; setBusy(false) }
  }

  function simulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) return
    if (file.size > 10_000_000 || !/\.xlsx$/i.test(file.name)) { setError('Selecciona un archivo XLSX de hasta 10 MB.'); return }
    void perform(async () => {
      const body = new FormData()
      uploadId.current ||= crypto.randomUUID()
      body.append('file', file); body.append('template_version', '1.0'); body.append('operation_id', uploadId.current)
      const { data } = await apiSession.request<ImportRecord>(base, { method: 'POST', body })
      if (!data?.id) throw new Error('No se pudo recuperar la revisión del archivo.')
      setReceipt(data.id)
    })
  }

  return <>
    <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="import-file">
      <h2 id="import-file">Revisar un archivo de Excel</h2>
      <button type="button" className={styles.action} disabled={busy} onClick={() => void perform(async () => {
        const blob = await apiSession.requestBlob(`${base}template/`, { method: 'POST', body: {} })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url; link.download = 'Plantilla_OviApp_v1.xlsx'; link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      })}>Descargar plantilla</button>
      <form className={styles.fields} onSubmit={simulate}>
        <label>Archivo XLSX<input type="file" accept=".xlsx" required disabled={busy} onChange={(event) => {
          uploadId.current = ''; setFile(event.target.files?.[0])
        }} /></label><button disabled={busy}>Simular importación</button>
      </form>
      <details><summary>Retomar una revisión guardada</summary>
        <form className={styles.fields} onSubmit={(event) => { event.preventDefault(); setReceipt(reference.trim().toLowerCase()) }}>
          <label>Referencia guardada<input value={reference} onChange={(event) => setReference(event.target.value)} required pattern={uuidPattern} /></label>
          <button disabled={busy}>Abrir revisión</button>
        </form>
      </details>
      {busy && <p role="status">Procesando…</p>}{error && <p role="alert">{error}</p>}
    </section>
    {receipt && <ImportSimulation key={receipt} path={`${base}${encodeURIComponent(receipt)}/`} />}
  </>
}

function ImportSimulation({ path }: { path: string }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState<string[]>([])
  const [evidence, setEvidence] = useState<string>()
  const [status, setStatus] = useState<{ error?: string; success?: string; busy?: boolean }>({})
  const confirmation = useRef<{ key: string; id: string }>(undefined)
  const pending = useRef(false)
  const record = useResource<ImportRecord>(path, revision)
  const units = useResource<ImportUnit[]>(`${path}units/?page=${page}&page_size=25`, revision)
  const reload = () => { setPage(1); setSelected([]); setEvidence(undefined); setRevision((value) => value + 1) }

  function work(action: () => Promise<void>, message: string) {
    if (pending.current) return
    pending.current = true; setStatus({ busy: true })
    void action().then(() => { setStatus({ success: message }); reload() }, (cause: unknown) => {
      setStatus({ error: cause instanceof Error ? cause.message : 'La operación no se pudo completar.' })
    }).finally(() => { pending.current = false })
  }

  return <section className={`${ui.panel} ${styles.panel}`} aria-labelledby="import-summary">
    <h2 id="import-summary">Resultado de la revisión</h2>
    <ResourceState {...record} retry={reload} />
    {record.result && <><dl className={styles.facts}>
      <div><dt>Válidos</dt><dd>{record.result.data.valid_units}</dd></div>
      <div><dt>Con errores</dt><dd>{record.result.data.invalid_units}</dd></div>
      <div><dt>Importados</dt><dd>{record.result.data.applied_units}</dd></div>
    </dl><RecoveryReference key={record.result.data.id} value={record.result.data.id} label="Guardar esta revisión para después" /></>}
    {status.error && <div role="alert"><p>{status.error}</p><button type="button" onClick={reload}>Actualizar simulación</button></div>}
    {status.success && <p role="status">{status.success}</p>}
    <ResourceState {...units} retry={reload} />
    {units.result && <><RanchTable label="Unidades de la simulación" columns={['Hoja', 'Filas', 'Estado', 'Observaciones', 'Acción']}
      rows={units.result.data.map((unit) => ({ id: unit.id, cells: [unit.sheet, unit.rows.join(', '), unitStates[unit.status] ?? '—',
        unit.errors.map(({ field, message }) => `${field ? `${field} · ` : ''}${message}`).join(' · ') || '—',
        unit.status === 'VALID' ? <label key="select"><input type="checkbox" checked={selected.includes(unit.id)} disabled={status.busy}
          onChange={(event) => setSelected((ids) => event.target.checked ? [...ids, unit.id] : ids.filter((id) => id !== unit.id))} /> Confirmar unidad</label> :
          unit.errors.some(({ code }) => code === 'EVIDENCE_PENDING') ? <button key="evidence" type="button" className={ui.textAction}
            disabled={status.busy} onClick={() => setEvidence(unit.id)}>Adjuntar evidencia</button> : '—'] }))} />
      <Pager pagination={units.result.meta.pagination} onPage={(next) => { setSelected([]); setEvidence(undefined); setPage(next) }} />
    </>}
    {selected.length > 0 && record.result && <button type="button" className={styles.action} disabled={status.busy} onClick={() => {
      const version = record.result?.data.version
      if (!version) return
      const key = `${version}:${selected.join(',')}`
      if (confirmation.current?.key !== key) confirmation.current = { key, id: crypto.randomUUID() }
      const operationId = confirmation.current.id
      work(async () => { await apiSession.request(`${path}confirm/`, { method: 'POST', body: {
        operation_id: operationId, unit_ids: selected, base_version: version, simulation_version: version,
      } }) }, 'Se procesaron las unidades seleccionadas. Consulta el resultado por unidad.')
    }}>Confirmar {selected.length} {selected.length === 1 ? 'unidad' : 'unidades'}</button>}
    {evidence && <ImportEvidence key={evidence} path={`${path}units/${encodeURIComponent(evidence)}/evidence/`} busy={status.busy}
      submit={(action) => work(action, 'Se adjuntó la evidencia y se actualizó la simulación.')} />}
  </section>
}

function ImportEvidence({ path, busy, submit }: { path: string; busy?: boolean; submit: (action: () => Promise<void>) => void }) {
  const operationId = useRef('')
  return <form className={styles.fields} onChange={() => { operationId.current = '' }} onSubmit={(event) => {
    event.preventDefault()
    const body = new FormData(event.currentTarget)
    const file = body.get('file')
    if (!(file instanceof File) || !file.size) return
    operationId.current ||= crypto.randomUUID()
    body.set('operation_id', operationId.current)
    submit(async () => {
      if (file.size > 5_000_000) throw new Error('La imagen debe pesar hasta 5 MB.')
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
      body.set('sha256', [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join(''))
      await apiSession.request(path, { method: 'POST', body })
    })
  }}><label>Referencia de evidencia de la hoja<input name="file_id" required pattern={uuidPattern} disabled={busy} /></label>
    <label>Imagen<input name="file" type="file" accept="image/jpeg,image/png,image/webp" required disabled={busy} /></label>
    <button disabled={busy}>Cargar evidencia</button>
  </form>
}
