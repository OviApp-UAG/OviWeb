import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { Ranch } from '../../features/association/affiliations'
import type { MemberAccess, TeamMember, TeamPermission } from '../../features/association/team'
import drawer from '../InviteMemberDrawer/InviteMemberDrawer.module.css'
import { ProfilePermissionFields } from '../ProfilePermissionFields/ProfilePermissionFields'
import styles from './MemberPermissionsDrawer.module.css'

function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
}

export function MemberPermissionsDrawer({ member, ranches, onClose, onSave }: {
  member: TeamMember
  ranches: readonly Ranch[]
  onClose: () => void
  onSave: (access: MemberAccess) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [ranchIds, setRanchIds] = useState(member.ranches.map(({ id }) => id))
  const [permissions, setPermissions] = useState<readonly TeamPermission[]>(member.permissions)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const editable = member.profile === 'Técnico evaluador'
  const available = ranches.filter(({ status }) => status === 'Activa')
  const changed = ranchIds.length !== member.ranches.length || ranchIds.some((id) => !member.ranches.some((ranch) => ranch.id === id)) ||
    permissions.length !== member.permissions.length || permissions.some((permission) => !member.permissions.includes(permission))

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    return () => element?.close()
  }, [])

  function close() {
    dialog.current?.close()
    onClose()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editable || !changed) return
    try {
      onSave({ ranchIds, permissions, reason })
      close()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron guardar los permisos.')
    }
  }

  return (
    <dialog ref={dialog} className={drawer.drawer} aria-labelledby="member-permissions-title" onCancel={(event) => {
      event.preventDefault()
      close()
    }}>
      <form className={drawer.form} onSubmit={submit}>
        <header className={drawer.header}>
          <h2 id="member-permissions-title">Permisos del integrante</h2>
          <button type="button" className={drawer.close} aria-label="Cerrar permisos" onClick={close}>×</button>
        </header>
        <div className={drawer.fields}>
          <div className={styles.member}>
            <strong>{member.name}</strong>
            <p>{member.profile}</p>
          </div>
          {!editable && <p className={drawer.hint}>El alcance administrativo se determina por el perfil de la asociación.</p>}
          <ProfilePermissionFields profile={member.profile} value={permissions} onChange={setPermissions} disabled={!editable} />
          <fieldset className={styles.group} disabled={!editable}>
            <legend>Ranchos asignados</legend>
            {available.map(({ id, name }) => (
              <label className={styles.option} key={id}>
                <input type="checkbox" checked={ranchIds.includes(id)}
                  onChange={() => setRanchIds((current) => toggle(current, id))} />
                {name}
              </label>
            ))}
            {!available.length && <p className={drawer.hint}>No hay ranchos con afiliación activa.</p>}
          </fieldset>
          {editable && !ranchIds.length && <p className={drawer.hint}>El integrante quedará sin acceso a ranchos hasta que se le asigne uno.</p>}
          {editable && <label>Motivo del cambio
            <textarea className={styles.reason} value={reason} onChange={(event) => setReason(event.target.value)}
              required minLength={10} maxLength={1000} rows={3} />
          </label>}
          {editable && error && <p role="alert" className={drawer.error}>{error}</p>}
        </div>
        <footer className={drawer.actions}>
          <button type="button" onClick={close}>{editable ? 'Cancelar' : 'Cerrar'}</button>
          {editable && <button type="submit" className={styles.save} disabled={!changed || reason.trim().length < 10}>Guardar cambios</button>}
        </footer>
      </form>
    </dialog>
  )
}
