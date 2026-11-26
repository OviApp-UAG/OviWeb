import { useState } from 'react'
import { InviteMemberDrawer } from '../../components/InviteMemberDrawer/InviteMemberDrawer'
import { MemberPermissionsDrawer } from '../../components/MemberPermissionsDrawer/MemberPermissionsDrawer'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { formatDate } from '../../features/association/affiliations'
import type { Ranch } from '../../features/association/affiliations'
import { getDemoTeam, getInvitationStatus, teamPermissionLabels } from '../../features/association/team'
import type { InvitationAction, MemberAccess, TeamAccess, TeamInvitation } from '../../features/association/team'
import styles from './Team.module.css'

function formatPhone(phone: string) {
  return phone.replace(/^(\+52)(\d{2})(\d{4})(\d{4})$/, '$1 $2 $3 $4')
}

export function Team({ ranches, invitations, access, showInvitations, onInvitationAction, onMemberAccess }: {
  ranches: readonly Ranch[]
  invitations: readonly TeamInvitation[]
  access: TeamAccess
  showInvitations: boolean
  onInvitationAction: (action: InvitationAction) => void
  onMemberAccess: (memberId: string, grant: MemberAccess) => void
}) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [memberId, setMemberId] = useState<string>()
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>()
  const [status, setStatus] = useState('Todas')
  const members = getDemoTeam(ranches, access)
  const selectedMember = members.find(({ id }) => id === memberId)
  const withStatus = invitations.map((item) => ({ ...item, currentStatus: getInvitationStatus(item) }))
  const visibleInvitations = withStatus.filter((item) => status === 'Todas' || item.currentStatus === status)

  function handleAction(action: InvitationAction) {
    try {
      onInvitationAction(action)
      const messages = { create: 'Invitación creada.', cancel: 'Invitación cancelada.', resend: 'Invitación reenviada.' }
      setFeedback({ text: messages[action.type] })
    } catch (cause) {
      setFeedback({ text: cause instanceof Error ? cause.message : 'No se pudo actualizar la invitación.', error: true })
    }
  }

  return (
    <main className={ui.page} id="equipo" tabIndex={-1}>
      <header className={`${ui.pageHeader} ${styles.header}`}>
        <div>
          <h1>Equipo y asignaciones</h1>
          <p>Integrantes, permisos e invitaciones de la asociación · Datos de demostración</p>
        </div>
        <button className={styles.invite} type="button" aria-haspopup="dialog" onClick={() => {
          setFeedback(undefined)
          setDrawerOpen(true)
        }}><span aria-hidden="true">+</span> Invitar integrante</button>
      </header>
      <nav className={styles.tabs} aria-label="Secciones de equipo">
        <a href="#equipo" aria-current={!showInvitations ? 'page' : undefined}>Integrantes</a>
        <a href="#equipo/invitaciones" aria-current={showInvitations ? 'page' : undefined}>Invitaciones</a>
      </nav>
      {feedback && <p className={styles.feedback} role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
      {showInvitations ? (
        <section className={styles.section} aria-labelledby="team-invitations-title">
          <div className={styles.sectionHeader}>
            <div>
              <h2 id="team-invitations-title">Invitaciones</h2>
              <p>{withStatus.filter((item) => item.currentStatus === 'Pendiente').length} pendientes de aceptación</p>
            </div>
            <label>Estado
              <select value={status} onChange={(event) => setStatus(event.target.value)}>
                {['Todas', 'Pendiente', 'Aceptada', 'Rechazada', 'Cancelada', 'Caducada'].map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
          </div>
          <RanchTable label="Invitaciones del equipo" columns={['Teléfono', 'Perfil', 'Ranchos asignados', 'Permisos', 'Invitada el', 'Vence el', 'Estado', 'Acciones']}
            rows={visibleInvitations.map((item) => ({
              id: item.id,
              cells: [
                formatPhone(item.phone), item.profile,
                item.ranchIds.map((id) => {
                  const ranch = ranches.find((entry) => entry.id === id)
                  return ranch ? ranch.name + (ranch.status === 'Activa' ? '' : ' (sin afiliación activa)') : undefined
                }).filter(Boolean).join(', ') || '—',
                item.permissions.length ? <details key="permissions" className={styles.invitationPermissions}>
                  <summary>Ver permisos ({item.permissions.length})</summary>
                  <ul>{item.permissions.map((permission) => <li key={permission}>{teamPermissionLabels[permission]}</li>)}</ul>
                </details> : 'Sin permisos',
                formatDate(item.sentAt), formatDate(item.expiresAt),
                <span key="status" className={styles.status} data-status={item.currentStatus}>{item.currentStatus}</span>,
                item.currentStatus === 'Pendiente' ? (
                  <button key="cancel" className={ui.textAction} type="button" aria-label={`Cancelar invitación para ${formatPhone(item.phone)}`} onClick={() => handleAction({ type: 'cancel', id: item.id })}>Cancelar</button>
                ) : item.currentStatus === 'Caducada' ? (
                  <button key="resend" className={ui.textAction} type="button" aria-label={`Reenviar invitación para ${formatPhone(item.phone)}`} onClick={() => handleAction({ type: 'resend', id: item.id })}>Reenviar</button>
                ) : '—',
              ],
            }))} />
        </section>
      ) : (
        <section className={styles.section} aria-label="Integrantes">
          <RanchTable label="Integrantes del equipo" columns={['Integrante', 'Perfil', 'Ranchos asignados', 'Estado', 'Acciones']}
            rows={members.map((member) => ({
              id: member.id,
              cells: [
                member.name, member.profile, member.ranches.map(({ name }) => name).join(', ') || 'Sin asignar',
                <span key="status" className={styles.status} data-status="Activo">Activo</span>,
                <button key="permissions" type="button" className={ui.textAction} aria-haspopup="dialog"
                  aria-label={`${member.profile === 'Técnico evaluador' ? 'Editar permisos' : 'Ver permisos'} de ${member.name}`} onClick={() => {
                    setFeedback(undefined)
                    setMemberId(member.id)
                  }}>{member.profile === 'Técnico evaluador' ? 'Editar permisos' : 'Ver permisos'}</button>,
              ],
            }))} />
        </section>
      )}
      {selectedMember && <MemberPermissionsDrawer key={selectedMember.id} member={selectedMember} ranches={ranches}
        onClose={() => setMemberId(undefined)} onSave={(grant) => {
          onMemberAccess(selectedMember.id, grant)
          setFeedback({ text: `Permisos y alcance de ${selectedMember.name} actualizados.` })
        }} />}
      {drawerOpen && <InviteMemberDrawer ranches={ranches} onClose={() => setDrawerOpen(false)} onInvite={(input) => {
        onInvitationAction({ type: 'create', input })
        setStatus('Todas')
        setDrawerOpen(false)
        setFeedback({ text: 'Invitación creada. Quedó pendiente de aceptación.' })
        window.location.hash = '#equipo/invitaciones'
      }} />}
    </main>
  )
}
