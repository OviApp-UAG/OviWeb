import { useEffect, useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import ui from '../../components/ui/ui.module.css'
import styles from './ReviewResolutionForm.module.css'

export function ReviewEvidenceNotice({ id, position, label = `Archivo ${position}` }: { id: string; position: number; label?: string }) {
  const [record, setRecord] = useState<{ text: string; url: string }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController>(undefined)

  useEffect(() => () => pending.current?.abort(), [])
  useEffect(() => {
    const url = record?.url
    if (url) return () => URL.revokeObjectURL(url)
  }, [record?.url])

  async function view() {
    if (record) {
      setRecord(undefined)
      return
    }
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    try {
      const blob = await apiSession.requestBlob(`/files/${encodeURIComponent(id)}/content/`, { signal: controller.signal })
      if (blob.type.split(';')[0] !== 'text/plain') throw new Error('El archivo no tiene el formato esperado.')
      const text = await blob.text()
      if (!controller.signal.aborted) setRecord({ text, url: URL.createObjectURL(blob) })
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'No se pudo consultar la evidencia.')
    } finally {
      pending.current = undefined
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return <div className={styles.evidence}>
    <button type="button" className={ui.textAction} aria-expanded={Boolean(record)} disabled={busy}
      onClick={() => void view()}>{busy ? 'Cargando archivo…' : record ? `Ocultar ${label.toLowerCase()}` : `Ver ${label.toLowerCase()}`}</button>
    {error && <p role="alert">{error}</p>}
    {record && <>
      <p style={{ whiteSpace: 'pre-wrap' }}>{record.text}</p>
      <a href={record.url} download={`bitacora-${position}.txt`}>Descargar archivo</a>
    </>}
  </div>
}
