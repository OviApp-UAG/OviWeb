import { useState } from 'react'
import { apiSession, localAuth } from '../../api/browserSession'
import { useSession } from '../../api/useSession'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import styles from './Access.module.css'

export function VerificationForm() {
  const { phase, user } = useSession()
  const [channel, setChannel] = useState<'phone' | 'email'>(user?.phone_verified && !user.email_verified ? 'email' : 'phone')
  const [contact, setContact] = useState((channel === 'phone' ? user?.telefono : user?.email) || '')
  const [challenge, setChallenge] = useState<{ id: string; code?: string }>()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!user) return <p>Inicia sesión para verificar un contacto.</p>
  return <>
    {error && <p role="alert" className={styles.registrationError}>{error}</p>}
    {challenge?.code && <p role="status" className={styles.registrationHint}>Código de verificación <strong>{challenge.code}</strong></p>}
    <PortalForm action={challenge ? 'Verificar código' : 'Solicitar código'} submitting={busy} onSubmit={() => {
      setBusy(true)
      setError('')
      const work = challenge ? apiSession.request(`/auth/verifications/${encodeURIComponent(challenge.id)}/confirm/`, { method: 'POST', body: { code: code.trim() } }).then(async () => {
        await apiSession.reloadUser()
        setCode('')
        setChallenge(undefined)
        window.location.hash = phase === 'unverified' ? '#resumen' : '#cuenta'
      }) : apiSession.request<{ challenge_id: string; code?: string }>(`/auth/${channel}-verifications/`, {
        method: 'POST', body: channel === 'phone' ? { telefono: contact.trim() } : { email: contact.trim() },
      }).then(({ data }) => { setChallenge({ id: data.challenge_id, code: data.code ?? localAuth.getChallengeCode() }) })
      void work.catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'No se pudo verificar el contacto.')).finally(() => setBusy(false))
    }}>
      {!challenge ? <>
        <label>Contacto<select value={channel} onChange={(event) => { const next = event.target.value as 'phone' | 'email'; setChannel(next); setContact((next === 'phone' ? user.telefono : user.email) || '') }}><option value="phone">Teléfono</option><option value="email">Correo electrónico</option></select></label>
        <label>{channel === 'phone' ? 'Teléfono con código de país' : 'Correo electrónico'}<input required value={contact} onChange={(event) => setContact(event.target.value)} type={channel === 'phone' ? 'tel' : 'email'} autoComplete={channel === 'phone' ? 'tel' : 'email'} /></label>
      </> : <label>Código de verificación<input required value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={20} /></label>}
    </PortalForm>
    {challenge && <button type="button" disabled={busy} onClick={() => { setChallenge(undefined); setCode(''); setError('') }}>Solicitar otro código</button>}
    <button type="button" disabled={busy} onClick={() => { setBusy(true); void apiSession.logout().then(() => { window.location.hash = '#acceso' }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'No se pudo cerrar la sesión.')).finally(() => setBusy(false)) }}>Cerrar sesión</button>
  </>
}
