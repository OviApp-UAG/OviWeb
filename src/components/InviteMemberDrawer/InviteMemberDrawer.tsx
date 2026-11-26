import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { Ranch } from '../../features/association/affiliations'
import { teamProfilePermissions, teamProfiles } from '../../features/association/team'
import type { InvitationInput, TeamPermission, TeamProfile } from '../../features/association/team'
import { ProfilePermissionFields } from '../ProfilePermissionFields/ProfilePermissionFields'
import styles from './InviteMemberDrawer.module.css'

export function InviteMemberDrawer({ ranches, onClose, onInvite }: {
  ranches: readonly Ranch[]
  onClose: () => void
  onInvite: (input: InvitationInput) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [phone, setPhone] = useState('')
  const [profile, setProfile] = useState<TeamProfile>('Técnico evaluador')
  const [permissionsByProfile, setPermissionsByProfile] = useState<Partial<Record<TeamProfile, readonly TeamPermission[]>>>({})
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const technician = profile === 'Técnico evaluador'
  const permissions = permissionsByProfile[profile] ?? teamProfilePermissions[profile]
  const available = ranches.filter(({ status }) => status === 'Activa')
  const visible = available.filter(({ name }) => name.toLocaleLowerCase('es-MX').includes(query.trim().toLocaleLowerCase('es-MX')))

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    return () => element?.close()
  }, [])

  function toggleRanch(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      onInvite({ phone: '+52' + phone.replace(/[\s()-]/g, ''), profile, ranchIds: technician ? selectedIds : [], permissions })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear la invitación.')
    }
  }

  return (
    <dialog ref={dialog} className={styles.drawer} aria-labelledby="invite-member-title" onCancel={(event) => {
      event.preventDefault()
      onClose()
    }}>
      <form className={styles.form} onSubmit={submit}>
        <header className={styles.header}>
          <h2 id="invite-member-title">Invitar integrante</h2>
          <button type="button" className={styles.close} aria-label="Cerrar invitación" onClick={onClose}>×</button>
        </header>
        <div className={styles.fields}>
          <label>Teléfono
            <span className={styles.phone}>
              <span aria-label="Clave de México">+52</span>
              <input type="tel" autoComplete="tel-national" inputMode="tel" placeholder="33 0000 0000" value={phone} onChange={(event) => setPhone(event.target.value)} required />
            </span>
          </label>
          <label>Perfil
            <select value={profile} onChange={(event) => {
              setProfile(event.target.value as TeamProfile)
              setError('')
            }}>
              {teamProfiles.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <ProfilePermissionFields profile={profile} value={permissions}
            onChange={(value) => setPermissionsByProfile((current) => ({ ...current, [profile]: value }))} />
          {technician && (
            <fieldset className={styles.ranches}>
              <legend>Ranchos asignados</legend>
              <details className={styles.picker}>
                <summary>Seleccionar ranchos</summary>
                <div className={styles.options}>
                  <input type="search" aria-label="Buscar ranchos" placeholder="Buscar ranchos…" value={query} onChange={(event) => setQuery(event.target.value)} />
                  {visible.map(({ id, name }) => (
                    <label className={styles.option} key={id}>
                      <input type="checkbox" checked={selectedIds.includes(id)} onChange={() => toggleRanch(id)} /> {name}
                    </label>
                  ))}
                  {!visible.length && <p>No hay ranchos disponibles para esta búsqueda.</p>}
                </div>
              </details>
              {selectedIds.length > 0 && <ul className={styles.selection}>
                {available.filter(({ id }) => selectedIds.includes(id)).map(({ id, name }) => (
                  <li key={id}><button type="button" aria-label={`Quitar ${name}`} onClick={() => toggleRanch(id)}>{name} <span aria-hidden="true">×</span></button></li>
                ))}
              </ul>}
            </fieldset>
          )}
          <p className={styles.hint}>La persona deberá aceptar la invitación dentro de OviApp.</p>
          {error && <p className={styles.error} role="alert">{error}</p>}
        </div>
        <footer className={styles.actions}>
          <button type="button" onClick={onClose}>Cancelar</button>
          <button type="submit">Crear invitación</button>
        </footer>
      </form>
    </dialog>
  )
}
