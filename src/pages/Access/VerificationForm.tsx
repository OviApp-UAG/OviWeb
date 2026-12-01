import { useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { useSession } from '../../api/useSession'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import styles from './Access.module.css'

export function VerificationForm() {
  const { user } = useSession()
  const [channel, setChannel] = useState<'phone' | 'email'>('phone')
  const [contact, setContact] = useState(user?.telefono || '')
  const [challenge, setChallenge] = useState<string>()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  if (!user) return <p>Inicia sesión para verificar un contacto.</p>
  if (user.contact_verification_required === false) return <>
    <p>En esta demostración puedes utilizar tu cuenta sin verificar el teléfono ni el correo.</p>
    <a href="#cuenta">Continuar a mi cuenta</a>
  </>
  return <>
    {error && <p role="alert" className={styles.registrationError}>{error}</p>}
    {notice && <p role="status" className={styles.registrationHint}>{notice}</p>}
    <PortalForm action={challenge ? 'Verificar código' : 'Solicitar código'} submitting={busy} onSubmit={() => {
      setBusy(true)
      setError('')
      const work = challenge ? apiSession.request(`/auth/verifications/${encodeURIComponent(challenge)}/confirm/`, { method: 'POST', body: { code } }).then(async () => {
        await apiSession.reloadUser()
        setCode('')
        setChallenge(undefined)
        setNotice('Contacto verificado.')
          window.location.hash = '#resumen'
      }) : apiSession.request<{ challenge_id: string }>(`/auth/${channel}-verifications/`, {
        method: 'POST', body: channel === 'phone' ? { telefono: contact } : { email: contact },
      }).then(({ data }) => { setChallenge(data.challenge_id); setNotice('Revisa el código recibido. Tiene vigencia limitada.') })
      void work.catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'No se pudo verificar el contacto.')).finally(() => setBusy(false))
    }}>
      {!challenge ? <>
        <label>Contacto<select value={channel} onChange={(event) => { const next = event.target.value as 'phone' | 'email'; setChannel(next); setContact((next === 'phone' ? user.telefono : user.email) || '') }}><option value="phone">Teléfono</option><option value="email">Correo electrónico</option></select></label>
        <label>{channel === 'phone' ? 'Teléfono con código de país' : 'Correo electrónico'}<input required value={contact} onChange={(event) => setContact(event.target.value)} type={channel === 'phone' ? 'tel' : 'email'} autoComplete={channel === 'phone' ? 'tel' : 'email'} /></label>
      </> : <label>Código de verificación<input required value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={128} /></label>}
    </PortalForm>
    {challenge && <button type="button" disabled={busy} onClick={() => { setChallenge(undefined); setCode(''); setNotice('') }}>Solicitar otro código</button>}
    <button type="button" disabled={busy} onClick={() => { setBusy(true); void apiSession.logout().then(() => { window.location.hash = '#acceso' }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'No se pudo cerrar la sesión.')).finally(() => setBusy(false)) }}>Cerrar sesión</button>
    <p className={styles.registrationHint}>El envío depende del servicio de verificación. El portal no genera códigos de acceso.</p>
  </>
}
