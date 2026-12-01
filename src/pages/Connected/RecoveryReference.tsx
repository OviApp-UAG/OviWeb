import { useState } from 'react'
import ui from '../../components/ui/ui.module.css'

export function RecoveryReference({ value, label }: { value: string; label: string }) {
  const [message, setMessage] = useState('')
  const [showManual, setShowManual] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setMessage('Referencia copiada.')
    } catch {
      setShowManual(true)
      setMessage('Selecciona la referencia y cópiala manualmente.')
    }
  }

  return <details>
    <summary>{label}</summary>
    <p>Guarda la referencia para volver a abrir este registro.</p>
    <button type="button" className={ui.textAction} onClick={() => void copy()}>Copiar referencia</button>
    {showManual && <label>Referencia de recuperación<input readOnly value={value} onFocus={(event) => event.currentTarget.select()} /></label>}
    {message && <p role="status">{message}</p>}
  </details>
}
