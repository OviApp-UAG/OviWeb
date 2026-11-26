import type { FormEvent, ReactNode } from 'react'
import styles from './PortalForm.module.css'

type PortalFormProps = {
  children: ReactNode
  action: string
  unavailable?: string
  submitting?: boolean
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void
}

export function PortalForm({ children, action, unavailable, submitting, onSubmit }: PortalFormProps) {
  const disabled = Boolean(unavailable || submitting || !onSubmit)
  return (
    <form className={styles.form} aria-busy={submitting} onSubmit={(event) => {
      event.preventDefault()
      if (!disabled) onSubmit?.(event)
    }}>
      <fieldset disabled={disabled}>{children}</fieldset>
      <div className={styles.actions}>
        <button disabled={disabled} type="submit">{action}</button>
        {unavailable && <p>{unavailable}</p>}
      </div>
    </form>
  )
}
