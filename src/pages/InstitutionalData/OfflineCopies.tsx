import { useEffect, useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import type { RanchData } from '../../api/types'
import { useResource } from '../../api/useResource'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import type { DemoRanchRecord } from '../../demo/ranchData'
import { RanchInventory } from '../AffiliatedRanches/ConnectedAffiliatedRanches'
import { ResourceState } from '../Connected/ResourceState'
import { ranchDate, requestDate } from '../Requests/affiliationRequests'
import styles from './InstitutionalData.module.css'

const lifetime = 7 * 24 * 60 * 60 * 1000
type Copy = { ranchId: string; savedAt: number; record: DemoRanchRecord }

function readCopies(key: string): Copy[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]') as Copy[]
    return Array.isArray(value) ? value.filter((copy) => copy && typeof copy.ranchId === 'string' &&
      Number.isFinite(copy.savedAt) && Array.isArray(copy.record?.inventory) &&
      Array.isArray(copy.record?.births) && Array.isArray(copy.record?.history)) : []
  } catch {
    return []
  }
}

export function OfflineCopies({ associationId, userId, canReadBirths }: {
  associationId: string; userId: string; canReadBirths: boolean
}) {
  const key = `oviweb.copias.1:${userId}:${associationId}`
  const [copies, setCopies] = useState(() => readCopies(key))
  const [ranchId, setRanchId] = useState('')
  const [opened, setOpened] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const saving = useRef<AbortController>(undefined)
  const scope = `/associations/${encodeURIComponent(associationId)}/ranches/`
  const resource = useResource<RanchData[]>(`${scope}?page_size=100`, revision)
  const ranches = resource.result?.data.filter(({ affiliation }) => affiliation?.association_id === associationId) ?? []
  const names = new Map(ranches.map(({ id, nombre }) => [id, nombre]))
  const visible = copies.filter((copy) => names.has(copy.ranchId))
  const selected = visible.find((copy) => copy.ranchId === opened && copy.savedAt + lifetime > now)

  useEffect(() => {
    const update = () => setNow(Date.now())
    const timer = window.setInterval(update, 60_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
      saving.current?.abort()
    }
  }, [])

  async function save() {
    if (!names.has(ranchId) || saving.current) return
    const controller = new AbortController()
    saving.current = controller
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { data } = await apiSession.request<DemoRanchRecord>(`${scope}${encodeURIComponent(ranchId)}/record/`,
        { signal: controller.signal })
      if (controller.signal.aborted) return
      const savedAt = Date.now()
      const updated = readCopies(key).filter((copy) => copy.ranchId !== ranchId && copy.savedAt + lifetime > savedAt)
      updated.push({ ranchId, savedAt, record: canReadBirths ? data : { ...data, births: [] } })
      localStorage.setItem(key, JSON.stringify(updated))
      setCopies(updated)
      setNow(savedAt)
      setMessage('Copia guardada.')
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'No se pudo guardar la copia.')
    } finally {
      saving.current = undefined
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  function remove(id: string) {
    setError('')
    setMessage('')
    try {
      const updated = readCopies(key).filter((copy) => copy.ranchId !== id)
      localStorage.setItem(key, JSON.stringify(updated))
      setCopies(updated)
      if (opened === id) setOpened('')
      setMessage('Copia retirada.')
    } catch {
      setError('No se pudo retirar la copia de este navegador.')
    }
  }

  return <section className={`${ui.panel} ${styles.filters}`}>
    <h2>Consulta sin conexión</h2>
    <p>Guarda un expediente de solo lectura en este navegador. Las copias vigentes se pueden abrir con el portal cargado.</p>
    <ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {ranches.length > 0 && <form className={styles.form} onSubmit={(event) => { event.preventDefault(); void save() }}>
      <label>Rancho afiliado <select value={ranchId} onChange={(event) => setRanchId(event.target.value)} required disabled={busy}>
        <option value="">Selecciona un rancho</option>
        {ranches.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
      </select></label>
      <button type="submit" disabled={busy || !ranchId}>{busy ? 'Guardando…' : 'Guardar copia'}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {resource.result && (visible.length > 0 ? <RanchTable label="Copias de expedientes"
      columns={['Rancho', 'Corte de la copia', 'Vigencia', 'Acciones']}
      rows={visible.map((copy) => {
        const valid = copy.savedAt + lifetime > now
        return { id: copy.ranchId, cells: [
          names.get(copy.ranchId), requestDate(new Date(copy.savedAt).toISOString()),
          valid ? requestDate(new Date(copy.savedAt + lifetime).toISOString()) : 'Vencida',
          <div key="actions">
            <button type="button" className={ui.textAction} disabled={!valid} onClick={() => {
              const current = Date.now()
              setNow(current)
              setOpened(copy.savedAt + lifetime > current ? copy.ranchId : '')
            }}>Abrir copia</button>{' '}
            <button type="button" className={ui.textAction} disabled={busy} onClick={() => remove(copy.ranchId)}>Retirar copia</button>
          </div>,
        ] }
      })} /> : <p>No hay copias guardadas para esta asociación.</p>)}
    {selected && <section className={styles.results} aria-label="Expediente guardado">
      <h3>{names.get(selected.ranchId)}</h3>
      <RanchInventory key={selected.ranchId} animals={selected.record.inventory} />
      {canReadBirths && <RanchTable label="Nacimientos registrados" columns={['Fecha', 'Madre', 'Crías', 'Estado']}
        rows={selected.record.births.map((birth) => ({ id: birth.mother + birth.date, cells: [
          ranchDate(birth.date), birth.mother, birth.offspring.join(', '), birth.state,
        ] }))} />}
      <RanchTable label="Historial de afiliación" columns={['Fecha', 'Movimiento']}
        rows={selected.record.history.map((event) => ({ id: event.title + event.date, cells: [ranchDate(event.date), event.title] }))} />
      <button type="button" className={ui.textAction} onClick={() => setOpened('')}>Cerrar copia</button>
    </section>}
  </section>
}
