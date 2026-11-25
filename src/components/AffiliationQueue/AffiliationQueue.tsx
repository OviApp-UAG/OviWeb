import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { formatDate, formatDateTime } from '../../features/association/affiliations'
import type { AffiliationCase, AffiliationDecision, Disposition } from '../../features/association/affiliations'
import { RanchTable } from '../RanchTable/RanchTable'
import ui from '../ui/ui.module.css'
import styles from './AffiliationQueue.module.css'

type Result = AffiliationDecision['result']
const actionLabels: Record<Result, string> = { Aceptada: 'Aceptar', Rechazada: 'Rechazar', 'Baja confirmada': 'Confirmar baja' }

export type AffiliationQueueData = {
  cases: readonly AffiliationCase[]
  decisions: Readonly<Record<string, AffiliationDecision>>
  onDecision: (id: string, decision: AffiliationDecision) => void
}

export function AffiliationQueue({ kind, cases, decisions, onDecision, renderDetails, note }: AffiliationQueueData & {
  kind: 'application' | 'withdrawal'
  renderDetails: (item: AffiliationCase, decision?: AffiliationDecision) => ReactNode
  note: ReactNode
}) {
  const [view, setView] = useState<'pending' | 'resolved'>('pending')
  const [selectedId, setSelectedId] = useState<string>()
  const [result, setResult] = useState<Result>()
  const [reason, setReason] = useState('')
  const [dispositions, setDispositions] = useState<Partial<Record<string, Disposition>>>({})
  const dialog = useRef<HTMLDialogElement>(null)
  const withdrawal = kind === 'withdrawal'
  const pending = cases.filter(({ id }) => !decisions[id])
  const resolved = cases.filter(({ id }) => decisions[id])
  const visible = view === 'pending' ? pending : resolved
  const selected = visible.find((item) => item.id === selectedId) ?? visible[0]
  const decision = selected && decisions[selected.id]
  const columns = ['Rancho', 'Ubicación general', ...(withdrawal ? ['Fecha de afiliación'] : []), 'Fecha de solicitud', 'Acción']

  useEffect(() => {
    if (result && !dialog.current?.open) dialog.current?.showModal()
  }, [result])

  function open(id: string, next: Result) {
    setSelectedId(id)
    setReason('')
    setDispositions({})
    setResult(next)
  }

  function close() {
    dialog.current?.close()
    setResult(undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || decision || !result || !reason.trim()) return
    const followUps: Record<string, Disposition> = {}
    for (const { id } of selected.followUps) {
      const disposition = dispositions[id]
      if (!disposition) return
      followUps[id] = disposition
    }
    onDecision(selected.id, { result, reason: reason.trim(), at: new Date().toISOString(), followUps })
    setView('resolved')
    close()
    document.getElementById('affiliation-result')?.focus()
  }

  return (
    <>
      <nav className={styles.navigation} aria-label="Afiliaciones">
        <a href="#afiliaciones" aria-current={!withdrawal ? 'page' : undefined}>Incorporaciones</a>
        <a href="#afiliaciones/bajas" aria-current={withdrawal ? 'page' : undefined}>Bajas</a>
      </nav>
      <div className={ui.tabs} role="group" aria-label="Estado de las solicitudes de afiliación">
        <button type="button" aria-pressed={view === 'pending'} onClick={() => setView('pending')}>Pendientes ({pending.length})</button>
        <button type="button" aria-pressed={view === 'resolved'} onClick={() => setView('resolved')}>Resueltas ({resolved.length})</button>
      </div>
      <RanchTable label={withdrawal ? 'Solicitudes de baja' : 'Solicitudes de incorporación'} columns={columns} rows={visible.map((item) => ({
        id: item.id,
        cells: [
          <button key="ranch" className={ui.textAction} type="button" aria-pressed={selected?.id === item.id} onClick={() => setSelectedId(item.id)}>{item.ranch.name}</button>,
          item.ranch.municipality,
          ...(withdrawal ? [item.ranch.affiliationDate ? formatDate(item.ranch.affiliationDate) : '—'] : []),
          formatDate(item.receivedAt),
          view === 'resolved' ? decisions[item.id].result : (
            <div key="actions" className={styles.actions}>
              <button className={styles.accept} type="button" aria-label={`${withdrawal ? 'Confirmar baja' : 'Aceptar incorporación'} de ${item.ranch.name}`} onClick={() => open(item.id, withdrawal ? 'Baja confirmada' : 'Aceptada')}>
                {withdrawal ? 'Confirmar baja' : 'Aceptar'}
              </button>
              {!withdrawal && <button className={styles.reject} type="button" aria-label={`Rechazar incorporación de ${item.ranch.name}`} onClick={() => open(item.id, 'Rechazada')}>Rechazar</button>}
            </div>
          ),
        ],
      }))} />
      <div className={styles.details} id="affiliation-result" tabIndex={-1}>
        {selected && (
          <>
            <div className={styles.column}>{renderDetails(selected, decision)}</div>
            <div className={styles.column}>
              <section className={`${ui.panel} ${styles.card}`}>
                <h2>Historial de atención</h2>
                <ol className={styles.history}>
                  {selected.history.map(({ at, text }) => <li key={at}><time dateTime={at}>{formatDateTime(at)}</time><p>{text}</p></li>)}
                  {decision && <li><time dateTime={decision.at}>{formatDateTime(decision.at)}</time><p>{decision.result} por {selected.reviewer}.</p><p>{decision.reason}</p></li>}
                </ol>
              </section>
              <aside className={styles.note}>{note}</aside>
            </div>
          </>
        )}
      </div>
      <dialog className={styles.dialog} ref={dialog} aria-labelledby="affiliation-dialog-title" onCancel={(event) => {
        event.preventDefault()
        close()
      }}>
        {result && selected && (
          <>
            <h2 id="affiliation-dialog-title">{actionLabels[result]} · {selected.ranch.name}</h2>
            <form onSubmit={submit}>
              {selected.followUps.map((item) => (
                <label key={item.id}>{item.id} · {item.title}
                  <select required value={dispositions[item.id] ?? ''} onChange={(event) => {
                    const value = event.target.value as Disposition
                    setDispositions((previous) => ({ ...previous, [item.id]: value }))
                  }}>
                    <option value="">Selecciona qué hacer con el trámite</option>
                    <option>Cerrar</option><option>Remitir al rancho</option>
                  </select>
                </label>
              ))}
              <label>Motivo de la decisión
                <textarea required maxLength={400} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
              </label>
              <div className={styles.actions}>
                <button className={styles.secondary} type="button" onClick={close}>Volver</button>
                <button className={result === 'Rechazada' ? styles.reject : styles.accept} type="submit" disabled={!reason.trim() || selected.followUps.some(({ id }) => !dispositions[id])}>
                  {actionLabels[result]}
                </button>
              </div>
            </form>
          </>
        )}
      </dialog>
    </>
  )
}
