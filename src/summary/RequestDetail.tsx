import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { demoUser } from './demo'
import type { DemoAction, DemoRequest } from './demo'

const dateFormat = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City',
})

export function RequestDetail({ request, onClose, onAction }: {
  request: DemoRequest
  onClose: () => void
  onAction: (action: DemoAction, reason?: string) => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [decision, setDecision] = useState<'approve' | 'reject'>('approve')
  const [reason, setReason] = useState('')
  const { responsible, firstAttendedAt, resolution } = request
  const isMine = responsible?.id === demoUser.id
  const status = resolution?.result ?? (firstAttendedAt ? 'En revisión' : 'Pendiente')

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  function perform(action: DemoAction, note?: string) {
    onAction(action, note)
    headingRef.current?.focus()
  }

  function resolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (reason.trim()) perform(decision, reason)
  }

  return (
    <dialog className="request-detail" ref={dialogRef} onClose={onClose} aria-labelledby="request-detail-title">
      <header className="request-detail-header">
        <div>
          <p>{request.reference} · {request.type.name}</p>
          <h2 id="request-detail-title" ref={headingRef} tabIndex={-1}>{request.title}</h2>
        </div>
        <form method="dialog">
          <button className="text-action" type="submit" autoFocus>Cerrar</button>
        </form>
      </header>
      <dl className="request-detail-info">
        <div><dt>Rancho</dt><dd>{request.ranch.name}</dd></div>
        <div><dt>Solicitante</dt><dd>{request.submittedBy}</dd></div>
        <div><dt>Recibida</dt><dd><time dateTime={request.receivedAt}>{dateFormat.format(new Date(request.receivedAt))}</time></dd></div>
        <div><dt>Responsable</dt><dd>{responsible?.name ?? 'Sin asignar'}</dd></div>
        <div><dt>Estado</dt><dd aria-live="polite">{status}</dd></div>
        <div>
          <dt>Primera atención</dt>
          <dd>{firstAttendedAt ? (
            <time dateTime={firstAttendedAt}>{dateFormat.format(new Date(firstAttendedAt))}</time>
          ) : request.firstAttentionOverdue ? 'Vencida' : 'Por registrar'}</dd>
        </div>
      </dl>
      <dl className="request-detail-info request-comparison">
        <div><dt>Registro original</dt><dd>{request.original}</dd></div>
        <div><dt>Cambio propuesto</dt><dd>{request.proposed}</dd></div>
        <div className="request-evidence"><dt>Evidencia de ejemplo</dt><dd>{request.evidence}</dd></div>
      </dl>
      <div className="request-detail-actions">
        {resolution ? (
          <p><strong>Motivo de la resolución</strong><br />{resolution.reason}</p>
        ) : !responsible ? (
          <button className="request-primary" type="button" onClick={() => perform('claim')}>Asignarme solicitud</button>
        ) : !isMine ? (
          <p>{responsible.name} está a cargo de esta solicitud.</p>
        ) : !firstAttendedAt ? (
          <button className="request-primary" type="button" onClick={() => perform('attend')}>Registrar primera atención</button>
        ) : (
          <form className="request-resolution" onSubmit={resolve}>
            <label>Resolución
              <select value={decision} onChange={(event) => setDecision(event.target.value === 'reject' ? 'reject' : 'approve')}>
                <option value="approve">Aprobar</option>
                <option value="reject">Rechazar</option>
              </select>
            </label>
            <label>Motivo de la resolución
              <textarea required maxLength={400} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
            </label>
            <button className="request-primary" type="submit" disabled={!reason.trim()}>Guardar resolución</button>
          </form>
        )}
      </div>
    </dialog>
  )
}
