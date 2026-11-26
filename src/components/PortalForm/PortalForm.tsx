import type { ReactNode } from 'react'
import styles from './PortalForm.module.css'

export function PortalForm({ children, action, unavailable }: { children: ReactNode; action: string; unavailable: string }) {
  return (
    <form className={styles.form} onSubmit={(event) => event.preventDefault()}>
      <fieldset disabled>{children}</fieldset>
      <div className={styles.actions}>
        <button disabled type="submit">{action}</button>
        <p>{unavailable}</p>
      </div>
    </form>
  )
}
