import { useEffect, useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import ui from '../../components/ui/ui.module.css'
import styles from './ReviewResolutionForm.module.css'

export function ReviewEvidenceLink({ id, position, label = `archivo ${position}` }: { id: string; position: number; label?: string }) {
  const [status, setStatus] = useState<{ busy?: boolean; url?: string; error?: string }>({})
  const pending = useRef<AbortController>(undefined)

  useEffect(() => () => pending.current?.abort(), [])

  async function loadLink() {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setStatus({ busy: true })
    try {
      const { data } = await apiSession.request<{ url: string; file_id: string }>(`/files/${encodeURIComponent(id)}/download/`, {
        method: 'POST', body: {}, signal: controller.signal,
      })
      const url = new URL(data.url)
      if (data.file_id !== id || !['http:', 'https:'].includes(url.protocol)) throw new Error('El enlace de evidencia no es válido.')
      if (!controller.signal.aborted) setStatus({ url: url.href })
    } catch (error) {
      if (!controller.signal.aborted) setStatus({ error: error instanceof Error ? error.message : 'No se pudo consultar la evidencia.' })
    } finally {
      pending.current = undefined
    }
  }

  return <div className={styles.evidence}>
    {status.url && <a href={status.url} target="_blank" rel="noreferrer">Abrir {label}</a>}
    <button className={ui.textAction} type="button" onClick={() => void loadLink()} disabled={status.busy}>
      {status.busy ? 'Preparando archivo…' : status.url ? `Renovar enlace del ${label}` : `Ver ${label}`}
    </button>
    {status.error && <span role="alert">{status.error}</span>}
  </div>
}
