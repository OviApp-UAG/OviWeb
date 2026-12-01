import type { Membership, OwnUser, SessionTokens } from '../api/types.ts'
import { associationId, fail, json, secondaryAssociationId, userIds } from './support.ts'

export type LocalStorageAccess = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type Account = { user: OwnUser; password: string }
type Identity = { userId: string; token: string }
type Channel = 'phone' | 'email'
type Challenge = { id: string; userId: string; kind: 'recover' | 'contact' | 'mfa-setup' | 'mfa-login';
  code: string; expiresAt: number; attempts: number; contact?: { channel: Channel; value: string } }
const password = 'prueba1!'
const sessionKey = 'oviweb.offline-demo.session'
const permissions = [
  'affiliation.read_shared', 'affiliation.read_frozen_archive', 'affiliation.resolve',
  'animal.read', 'birth.read', 'correction.resolve', 'export.read_allowed', 'finance.view',
  'measurement.read', 'reproduction.read', 'vinculo.manage_institutional_members', 'vinculo.read',
]
const emailValue = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase() : ''
const phoneValue = (value: unknown) => typeof value === 'string' ? value.replace(/[\s()-]/g, '') : ''
const validEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
const validPhone = (value: string) => /^\+[1-9]\d{7,14}$/.test(value)
const validPassword = (value: unknown): value is string => typeof value === 'string' && value.length >= 8 && value.length <= 128

function membership(id: string, scopeId: string, name: string, principal: boolean): Membership {
  return { id, scope_type: 'ASSOCIATION', scope_id: scopeId, scope_name: name, profile: 'ASSOCIATION_ADMIN',
    permissions: [...permissions], principal }
}

function initialAccounts(): Account[] {
  const primary = (suffix: string) => membership('cccccccc-cccc-4ccc-8ccc-ccccccccccc' + suffix,
    associationId, 'Asociación Ganadera de Ovinocultores de Tlaquepaque', true)
  const common = { version: 1, phone_verified: true, email_verified: true, contact_verification_required: false, mfa_enabled: false }
  return [
    { password, user: { ...common, id: userIds[0], nombre: 'Ana Salgado', email: 'prueba@prueba.com', telefono: '+520000000000',
      memberships: [primary('1'), membership('cccccccc-cccc-4ccc-8ccc-ccccccccccc5', secondaryAssociationId, 'Asociación Ovina del Valle', false)] } },
    { password, user: { ...common, id: userIds[1], nombre: 'Luis Herrera', email: 'demo@demo.com', telefono: '+523300000000',
      memberships: [primary('2')] } },
  ]
}

export function createLocalAuthData(storage?: LocalStorageAccess) {
  const accounts = initialAccounts()
  const challenges = new Map<string, Challenge>()
  let secondFactor: Challenge | undefined
  let session: Identity | undefined
  try {
    const saved = JSON.parse(storage?.getItem(sessionKey) || 'null')
    if (saved && typeof saved.token === 'string' && accounts.some(({ user }) => user.id === saved.userId)) session = saved
  } catch { /* Storage can be unavailable in a restricted tab. */ }

  const lookup = (identifier: unknown) => accounts.find(({ user }) =>
    user.email === emailValue(identifier) || Boolean(user.telefono && user.telefono === phoneValue(identifier)))
  const findById = (id: string) => accounts.find(({ user }) => user.id === id)
  const current = () => session ? findById(session.userId) : undefined

  function tokens(account: Account, identity: Identity) {
    return json({ access_token: identity.token, session_id: identity.token, expires_in: 3600, user: account.user } satisfies SessionTokens)
  }

  function signIn(account: Account) {
    session = { userId: account.user.id, token: crypto.randomUUID() }
    secondFactor = undefined
    try { storage?.setItem(sessionKey, JSON.stringify(session)) } catch { /* The active tab can still sign in. */ }
    return tokens(account, session)
  }

  function challenge(account: Account, kind: Challenge['kind'], contact?: Challenge['contact']) {
    const code = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000)
    const issued = { id: crypto.randomUUID(), userId: account.user.id, kind, code, contact, expiresAt: Date.now() + 600_000, attempts: 0 }
    for (const [id, prior] of challenges) {
      if (prior.expiresAt <= Date.now() || (prior.kind === kind && prior.userId === account.user.id)) challenges.delete(id)
    }
    challenges.set(issued.id, issued)
    return issued
  }

  function check(item: Challenge | undefined, kind: Challenge['kind'], code: unknown, userId?: string) {
    if (!item || item.kind !== kind || (userId && item.userId !== userId) || item.expiresAt <= Date.now()) return undefined
    item.attempts++
    if (item.attempts > 5 || String(code ?? '').trim() !== item.code) return undefined
    challenges.delete(item.id)
    return item
  }

  function challengeResponse(item: Challenge) {
    return json({ challenge_id: item.id, code: item.code })
  }

  function inSession(token: string | null) {
    return session && token === 'Bearer ' + session.token ? current() : undefined
  }

  function handle(path: string, method: string, body: Record<string, unknown>, token: string | null): Response {
    const isPost = method === 'POST'
    if (isPost && path === '/auth/register/') {
      const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : ''
      const email = emailValue(body.email)
      const telefono = phoneValue(body.telefono)
      if (nombre.length < 2 || nombre.length > 120 || !validEmail(email) || !validPhone(telefono) || !validPassword(body.password)) {
        return fail(400, 'Revisa el nombre, el correo, el teléfono y la contraseña.')
      }
      if (lookup(email) || lookup(telefono)) return fail(400, 'El correo o el teléfono ya está asociado a una cuenta.')
      const user = { id: crypto.randomUUID(), version: 1, nombre, email, telefono, phone_verified: false,
        email_verified: false, mfa_enabled: false, contact_verification_required: true, memberships: [] } satisfies OwnUser
      accounts.push({ user, password: body.password })
      return json({ id: user.id }, 201)
    }
    if (isPost && path === '/auth/login/') {
      const account = lookup(body.identifier)
      secondFactor = undefined
      if (!account || body.password !== account.password) return fail(401, 'Los datos de acceso no coinciden.')
      if (account.user.mfa_enabled) {
        secondFactor = challenge(account, 'mfa-login')
        return fail(400, 'Confirma el segundo factor.', 'SECOND_FACTOR_REQUIRED')
      }
      return signIn(account)
    }
    if (isPost && path === '/auth/mfa/login/confirm/') {
      const confirmed = check(secondFactor, 'mfa-login', body.code)
      const account = confirmed && findById(confirmed.userId)
      return account ? signIn(account) : fail(400, 'El código no coincide o ya venció.')
    }
    if (isPost && path === '/auth/refresh/') {
      const account = current()
      return account && session ? tokens(account, session) : fail(401, 'Inicia sesión.')
    }
    if (isPost && path === '/auth/recovery/start/') {
      const account = lookup(body.identifier)
      return account ? challengeResponse(challenge(account, 'recover')) : fail(400, 'Verifica el correo o el teléfono.')
    }
    if (isPost && path === '/auth/recovery/finish/') {
      if (!validPassword(body.password)) return fail(400, 'La contraseña nueva debe tener de 8 a 128 caracteres.')
      const item = check(challenges.get(String(body.challenge_id)), 'recover', body.code)
      const account = item && findById(item.userId)
      if (!account) return fail(400, 'El código no coincide o ya venció.')
      account.password = body.password
      if (session?.userId === account.user.id) clearSession()
      return json(null)
    }

    const account = inSession(token)
    if (!account) return fail(401, 'Inicia sesión.')
    const { user } = account
    if (isPost && (path === '/auth/logout/' || path === '/auth/logout-all/')) {
      clearSession()
      return new Response(null, { status: 204 })
    }
    if (isPost && path === '/auth/reauthenticate/') {
      return body.password === account.password ? new Response(null, { status: 204 }) : fail(401, 'La contraseña no coincide.')
    }
    if (isPost && path === '/auth/activity/') return new Response(null, { status: 204 })
    if (path === '/auth/me/') {
      if (method === 'GET') return json(user)
      if (method === 'PATCH') {
        if (body.base_version !== user.version) return fail(409, 'El perfil cambió.')
        const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : ''
        if (nombre.length < 2 || nombre.length > 120) return fail(400, 'Escribe un nombre válido.')
        user.nombre = nombre
        user.version++
        return json(user)
      }
    }
    if (!isPost) return fail(404, 'Esta consulta no está disponible.')
    if (path === '/auth/password/change/') {
      if (body.password !== account.password) return fail(400, 'La contraseña actual no coincide.')
      if (!validPassword(body.new_password)) return fail(400, 'La contraseña nueva debe tener de 8 a 128 caracteres.')
      account.password = body.new_password
      return json(null)
    }
    const verificationChannel = /^\/auth\/(phone|email)-verifications\/$/.exec(path)?.[1] as Channel | undefined
    if (path === '/auth/contact/change/' || verificationChannel) {
      if (!verificationChannel && body.password !== account.password) return fail(400, 'La contraseña actual no coincide.')
      const channel = verificationChannel || body.channel
      if (channel !== 'phone' && channel !== 'email') return fail(400, 'Elige el medio de contacto.')
      const input = verificationChannel ? (channel === 'phone' ? body.telefono : body.email) : body.contact
      const value = channel === 'phone' ? phoneValue(input) : emailValue(input)
      if (!(channel === 'phone' ? validPhone(value) : validEmail(value))) return fail(400, 'Revisa el dato de contacto.')
      const owner = lookup(value)
      if (owner && owner.user.id !== user.id) return fail(400, 'El dato ya corresponde a otra cuenta.')
      return challengeResponse(challenge(account, 'contact', { channel, value }))
    }
    const verificationId = /^\/auth\/verifications\/([^/]+)\/confirm\/$/.exec(path)?.[1]
    if (path === '/auth/contact/confirm/' || verificationId) {
      const item = check(challenges.get(verificationId || String(body.challenge_id)), 'contact', body.code, user.id)
      if (!item?.contact) return fail(400, 'El código no coincide o ya venció.')
      const { channel, value } = item.contact
      const owner = lookup(value)
      if (owner && owner.user.id !== user.id) return fail(400, 'El dato ya corresponde a otra cuenta.')
      if (channel === 'phone') { user.telefono = value; user.phone_verified = true }
      else { user.email = value; user.email_verified = true }
      user.version++
      return json(user)
    }
    if (path === '/auth/mfa/start/') {
      return body.password === account.password ? challengeResponse(challenge(account, 'mfa-setup')) :
        fail(400, 'La contraseña actual no coincide.')
    }
    if (path === '/auth/mfa/confirm/') {
      if (!check(challenges.get(String(body.challenge_id)), 'mfa-setup', body.code, user.id)) return fail(400, 'El código no coincide o ya venció.')
      user.mfa_enabled = true
      return json(user)
    }
    if (path === '/auth/mfa/disable/') {
      if (body.password !== account.password) return fail(400, 'La contraseña actual no coincide.')
      user.mfa_enabled = false
      return json(user)
    }
    return fail(404, 'Esta consulta no está disponible.')
  }

  function clearSession() {
    session = undefined
    secondFactor = undefined
    try { storage?.removeItem(sessionKey) } catch { /* The active session is already cleared. */ }
  }

  return { handle, user: (token: string | null) => inSession(token)?.user,
    getChallengeCode: () => secondFactor && secondFactor.expiresAt > Date.now() ? secondFactor.code : undefined }
}
