import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { apiSession } from '../../api/browserSession'
import { ApiError } from '../../api/session'
import styles from '../../components/InviteMemberDrawer/InviteMemberDrawer.module.css'
import team from './Team.module.css'

export type TeamCommand = { path: string; method: 'POST' | 'PATCH'; body: Record<string, unknown> }
type TeamResult = { id: string; version: number }

export function TeamOperation({ title, action, makeCommand, close, saved, refresh, children, inline = false }: {
  title: string
  action: string
  makeCommand: () => TeamCommand
  close: () => void
  saved: () => void
  refresh: () => void
  children: ReactNode
  inline?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  const [status, setStatus] = useState<'ready' | 'saving' | 'retry' | 'refresh'>('ready')
  const [error, setError] = useState('')
  const pending = useRef(false)
  const attempt = useRef<TeamCommand>(undefined)

  useEffect(() => {
    if (inline) {
      heading.current?.focus()
      return
    }
    const element = dialog.current
    if (element && !element.open) element.showModal()
    return () => element?.close()
  }, [inline])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current || status === 'refresh') return
    pending.current = true
    setStatus('saving')
    setError('')
    try {
      const { path, method, body } = attempt.current ??= makeCommand()
      const { data, meta: { receipt } } = await apiSession.request<TeamResult>(path, { method, body })
      if (!data || typeof data.id !== 'string' || !Number.isInteger(data.version) ||
        !receipt || receipt.operation_id !== body.operation_id || receipt.status !== 'CONFIRMED' ||
        receipt.resource_id !== data.id || receipt.resource_version !== data.version) {
        throw new ApiError(502, 'No se pudo comprobar el resultado de la operación.')
      }
      saved()
    } catch (cause) {
      const uncertain = cause instanceof ApiError && (cause.status === 0 || cause.status >= 500)
      if (!uncertain) attempt.current = undefined
      setStatus(uncertain ? 'retry' : cause instanceof ApiError && [403, 404, 409].includes(cause.status) ? 'refresh' : 'ready')
      setError(cause instanceof Error ? cause.message : 'No se pudo actualizar el equipo.')
    } finally {
      pending.current = false
    }
  }

  const form = (
    <form className={`${styles.form}${inline ? ` ${team.inlineForm}` : ''}`} onSubmit={submit}>
      <header className={styles.header}><h2 id={titleId} ref={heading} tabIndex={inline ? -1 : undefined}>{title}</h2></header>
      <div className={styles.fields}>
        <fieldset className={team.operationFields} disabled={status !== 'ready'}>{children}</fieldset>
        {error && <p role="alert" className={styles.error}>{error}</p>}
      </div>
      <footer className={styles.actions}>
        <button type="button" onClick={close} disabled={status === 'saving'}>{inline ? 'Cancelar' : 'Cerrar'}</button>
        {status === 'refresh' ? <button type="button" onClick={refresh}>Actualizar datos</button> :
          <button type="submit" disabled={status === 'saving'}>
            {status === 'saving' ? 'Guardando…' : status === 'retry' ? 'Reintentar la misma operación' : action}
          </button>}
      </footer>
    </form>
  )
  if (inline) return <aside id="team-invitation" className={team.invitationPanel} aria-labelledby={titleId}>{form}</aside>
  return <dialog ref={dialog} className={styles.drawer} aria-labelledby={titleId} onCancel={(event) => {
    event.preventDefault()
    if (status !== 'saving') close()
  }}>{form}</dialog>
}
