import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import type { ApiResult } from '../../api/types'
import ui from '../../components/ui/ui.module.css'
import styles from './ReviewResolutionForm.module.css'

type Props = {
  path: string
  version: number
  resourceVersion?: number
  firstResourceVersion?: number
  decisions: readonly { value: string; label: string }[]
  confirms: (result: ApiResult<unknown>, operationId: string, decision: string) => boolean
  onResolved: (result: unknown) => void
  refresh: () => void
  embedded?: boolean
}

type ResolutionCommand = {
  operation_id: string
  base_version: number
  decision: string
  motivo: string
  resource_version?: number
  first_resource_version?: number
}

export function ReviewResolutionForm({ path, version, resourceVersion, firstResourceVersion, decisions, confirms, onResolved, refresh, embedded }: Props) {
  const [decision, setDecision] = useState('')
  const [reason, setReason] = useState('')
  const [status, setStatus] = useState<'ready' | 'saving' | 'retry' | 'refresh'>('ready')
  const [error, setError] = useState('')
  const pending = useRef(false)
  const attempt = useRef<ResolutionCommand | undefined>(undefined)
  const reasonLength = [...reason.trim()].length
  const ready = decisions.some((option) => option.value === decision) && reasonLength >= 10 && reasonLength <= 1000

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || pending.current || status === 'refresh') return
    pending.current = true
    setStatus('saving')
    setError('')
    try {
      const body = attempt.current ??= {
        operation_id: crypto.randomUUID(), base_version: version, decision, motivo: reason.trim(),
        resource_version: resourceVersion, first_resource_version: firstResourceVersion,
      }
      const result = await apiSession.request<unknown>(path, { method: 'POST', body })
      if (!confirms(result, body.operation_id, body.decision)) throw new ApiError(502, 'No se pudo comprobar la resolución.')
      setStatus('refresh')
      onResolved(result.data)
    } catch (cause) {
      const uncertain = cause instanceof ApiError && (cause.status === 0 || cause.status >= 500)
      if (!uncertain) attempt.current = undefined
      setStatus(uncertain ? 'retry' : cause instanceof ApiError && [403, 404, 409].includes(cause.status) ? 'refresh' : 'ready')
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar la resolución.')
    } finally {
      pending.current = false
    }
  }

  const form = (
    <form className={styles.form} onSubmit={submit}>
      <fieldset disabled={status !== 'ready'}>
        <label>Decisión
          <select required value={decision} onChange={(event) => setDecision(event.target.value)}>
            <option value="">Selecciona una decisión</option>
            {decisions.map(({ value, label }) => <option value={value} key={value}>{label}</option>)}
          </select>
        </label>
        <label>Motivo (de 10 a 1000 caracteres)
          <textarea value={reason} required rows={4} onChange={(event) => setReason(event.target.value)} />
        </label>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {status === 'refresh' ? <button type="button" onClick={refresh}>Volver a consultar</button> :
        <button type="submit" disabled={status === 'saving' || !ready}>
          {status === 'saving' ? 'Guardando…' : status === 'retry' ? 'Reintentar la misma resolución' : 'Guardar resolución'}
        </button>}
      {status === 'retry' && <button type="button" onClick={refresh}>Volver a consultar</button>}
    </form>
  )

  return embedded ? form : <section className={`${ui.panel} ${styles.panel}`}>
    <h2>Resolver revisión</h2>
    {form}
  </section>
}
