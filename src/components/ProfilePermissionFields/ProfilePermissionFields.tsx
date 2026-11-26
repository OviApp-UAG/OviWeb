import { teamPermissionLabels, teamProfilePermissions } from '../../features/association/team'
import type { TeamPermission, TeamProfile } from '../../features/association/team'
import styles from './ProfilePermissionFields.module.css'

export function ProfilePermissionFields({ profile, value, onChange, disabled = false }: {
  profile: TeamProfile
  value: readonly TeamPermission[]
  onChange: (permissions: readonly TeamPermission[]) => void
  disabled?: boolean
}) {
  const available: readonly TeamPermission[] = teamProfilePermissions[profile]
  return (
    <fieldset className={styles.group} disabled={disabled}>
      <legend>Permisos del perfil</legend>
      {available.map((permission) => (
        <label className={styles.option} key={permission}>
          <input type="checkbox" checked={value.includes(permission)} onChange={(event) => {
            const checked = event.target.checked
            onChange(available.filter((item) => item === permission ? checked : value.includes(item)))
          }} />
          {teamPermissionLabels[permission]}
        </label>
      ))}
      {profile === 'Veterinario institucional' && <p className={styles.hint}>El acceso a un rancho requiere una invitación de su dueño.</p>}
    </fieldset>
  )
}
