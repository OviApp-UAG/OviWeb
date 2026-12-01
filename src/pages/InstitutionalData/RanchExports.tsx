import { useEffect, useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import { useResource } from '../../api/useResource'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { ResourceState } from '../Connected/ResourceState'
import { RecoveryReference } from '../Connected/RecoveryReference'
import { dateLabel } from '../Connected/animalLabels'
import styles from './InstitutionalData.module.css'

const sections = [
  { id: 'ANIMALS', label: 'Animales', permissions: ['animal.read'] },
  { id: 'STAYS', label: 'Permanencias', permissions: ['animal.read', 'movement.read'] },
  { id: 'MEASUREMENTS', label: 'Mediciones', permissions: ['measurement.read'] },
  { id: 'REPRODUCTION', label: 'Reproducción', permissions: ['reproduction.read', 'birth.read'] },
  { id: 'HEALTH', label: 'Sanidad', permissions: ['health.read'] },
  { id: 'FINANCES', label: 'Finanzas', permissions: ['finance.view'] },
] as const
type Section = (typeof sections)[number]['id']

type Part = { part_number: number; filename: string; bytes: number; sha256: string; content_type: string }
type Manifest = {
  id: string; version: number; alcance: { tipo: string; ranch_id: string; association_id?: string }; fecha_corte: string; emitido_en: string
  schema_version: string; sections: Section[]; parts: Part[]; manifest_parts?: Part[]; origen: string
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const xlsxType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export function RanchExports({ ranch, permissions, associationId, scopePath }: {
  ranch: { id: string; name: string }; permissions: ReadonlySet<string>; associationId?: string; scopePath: string
}) {
  const [reference, setReference] = useState('')
  const [id, setId] = useState('')
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const canRead = permissions.has('export.read_allowed')
  const canCreate = !associationId && canRead && permissions.has('export.execute')
  const path = `${scopePath}/exports/`
  const detailPath = `${path}${encodeURIComponent(id)}/`
  const result = useResource<Manifest>(canRead && id ? detailPath : undefined, revision)
  const manifest = result.result?.data
  const belongsToRanch = manifest?.id === id && manifest.alcance?.tipo === 'RANCH' && manifest.alcance.ranch_id === ranch.id &&
    manifest.alcance.association_id === associationId
  const setExport = (exportId: string) => { setError(''); setId(exportId); setRevision((value) => value + 1) }

  return <section className={`${ui.panel} ${styles.filters}`}>
    <h2>Exportaciones · {ranch.name}</h2>
    {!canRead ? <p>Tu perfil necesita permiso de lectura de exportaciones.</p> : <>
      {canCreate ? <CreateExport path={path} ranchId={ranch.id} permissions={permissions} onCreated={setExport} /> :
        <p>Abre una exportación guardada para descargar sus archivos.</p>}
      <details><summary>Abrir una exportación anterior</summary><form className={styles.form} onSubmit={(event) => {
        event.preventDefault()
        const value = reference.trim().toLowerCase()
        if (!uuid.test(value)) { setError('Escribe una referencia de exportación válida.'); return }
        setExport(value)
      }}>
        <label>Referencia guardada<input value={reference} onChange={(event) => setReference(event.target.value)} maxLength={40} required /></label>
        <button>Abrir exportación</button>
      </form>{error && <p role="alert">{error}</p>}</details>
      <ResourceState {...result} retry={() => setRevision((value) => value + 1)} />
      {manifest && !belongsToRanch && <p role="alert">La respuesta no corresponde a la exportación ni al rancho elegidos.</p>}
      {manifest && belongsToRanch && <ExportManifest key={manifest.id} manifest={manifest} path={detailPath} />}
    </>}
  </section>
}

function CreateExport({ path, ranchId, permissions, onCreated }: {
  path: string; ranchId: string; permissions: ReadonlySet<string>; onCreated: (id: string) => void
}) {
  const available = sections.filter(({ permissions: needs }) => needs.every((permission) => permissions.has(permission)))
  const [selection, setSelection] = useState<Section[]>([])
  const [cut, setCut] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const current = useRef<AbortController>(undefined)
  const attempt = useRef<{ input: string; operationId: string }>(undefined)
  const authorized = selection.filter((id) => available.some((section) => section.id === id))
  useEffect(() => () => current.current?.abort(), [])

  async function create() {
    if (current.current || !authorized.length || !cut) return
    if (from > cut || to > cut || (to && from > to)) { setError('El periodo debe estar ordenado y quedar dentro de la fecha de corte.'); return }
    const controller = new AbortController()
    current.current = controller
    setBusy(true)
    setError('')
    try {
      const body = { sections: authorized, fecha_corte: cut, fecha_desde: from || undefined, fecha_hasta: to || undefined }
      const input = JSON.stringify(body)
      if (attempt.current?.input !== input) attempt.current = { input, operationId: crypto.randomUUID() }
      const { data } = await apiSession.request<Manifest>(path, {
        method: 'POST', body: { ...body, operation_id: attempt.current.operationId }, signal: controller.signal,
      })
      if (!uuid.test(data.id) || data.alcance?.ranch_id !== ranchId) throw new Error('No se pudo confirmar la exportación guardada.')
      attempt.current = undefined
      if (!controller.signal.aborted) onCreated(data.id)
    } catch (cause) {
      if (cause instanceof ApiError && cause.status >= 400 && cause.status < 500) attempt.current = undefined
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'No se pudo preparar la exportación.')
    } finally {
      current.current = undefined
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  if (!available.length) return <p>El perfil no permite exportar ninguna sección de este rancho.</p>
  return <form className={styles.form} onSubmit={(event) => { event.preventDefault(); void create() }}>
    <fieldset disabled={busy} className={styles.form}><legend>Preparar exportación XLSX</legend>
      <div className={styles.fields}>
        <label>Fecha de corte<input required type="date" value={cut} onChange={(event) => setCut(event.target.value)} /></label>
        <label>Desde<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>Hasta<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      </div>
      <div className={styles.fields} role="group" aria-label="Secciones a exportar">
        {available.map(({ id, label }) => <label key={id}><input type="checkbox" checked={selection.includes(id)}
          onChange={(event) => setSelection(event.target.checked ? [...selection, id] : selection.filter((value) => value !== id))} /> {label}</label>)}
      </div>
      <button disabled={!authorized.length}>{busy ? 'Preparando…' : 'Preparar exportación'}</button>
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </form>
}

function ExportManifest({ manifest, path }: { manifest: Manifest; path: string }) {
  const current = useRef<AbortController>(undefined)
  const [busy, setBusy] = useState<number>()
  const [error, setError] = useState('')
  useEffect(() => () => current.current?.abort(), [])

  async function download(part: Part) {
    if (current.current) return
    const controller = new AbortController()
    current.current = controller
    setBusy(part.part_number)
    setError('')
    try {
      const { data } = await apiSession.request<{ url: string; part_number: number }>(`${path}download/`, {
        method: 'POST', body: { part_number: part.part_number }, signal: controller.signal,
      })
      const prefix = `/api/v1${path}download/`
      const tail = typeof data?.url === 'string' && data.url.startsWith(prefix) ? data.url.slice(prefix.length) : ''
      if (data.part_number !== part.part_number || !/^[A-Za-z0-9_.:-]+\/$/.test(tail)) {
        throw new Error('La liga de descarga no corresponde al archivo solicitado.')
      }
      const blob = await apiSession.requestBlob(`${path}download/${tail}`, { signal: controller.signal })
      const mime = part.content_type
      if (blob.size !== part.bytes || blob.type !== mime || !([xlsxType, 'application/json'].includes(mime))) {
        throw new Error('El archivo no coincide con el manifiesto de la exportación.')
      }
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))
      const checksum = Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')
      if (checksum !== part.sha256) throw new Error('El archivo no superó la comprobación de integridad.')
      if (controller.signal.aborted) return
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = part.filename
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'No se pudo descargar el archivo.')
    } finally {
      current.current = undefined
      if (!controller.signal.aborted) setBusy(undefined)
    }
  }

  return <div className={styles.results}>
    <h3>Exportación preparada</h3>
    <dl className={styles.facts}>
      <div><dt>Datos al</dt><dd>{dateLabel(manifest.fecha_corte)}</dd></div>
      <div><dt>Secciones</dt><dd>{manifest.sections.map((value) => sections.find(({ id }) => id === value)?.label ?? value).join(', ')}</dd></div>
    </dl>
    <RanchTable label="Archivos de la exportación" columns={['Parte', 'Archivo', 'Tamaño', 'Acción']}
      rows={[...manifest.parts, ...(manifest.manifest_parts ?? [])].map((part) => ({ id: String(part.part_number), cells: [
        part.part_number, part.content_type === xlsxType ? 'Hoja de Excel' : 'Datos de la exportación (JSON)', `${number.format(part.bytes)} bytes`,
        <button type="button" key="download" disabled={busy !== undefined} className={ui.textAction} onClick={() => void download(part)}>
          {part.part_number === busy ? 'Descargando…' : 'Descargar parte'}
        </button>,
      ] }))} />
    {error && <p role="alert">{error}</p>}
    <RecoveryReference value={manifest.id} label="Guardar esta exportación para después" />
  </div>
}

const number = new Intl.NumberFormat('es-MX')
