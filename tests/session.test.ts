import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SessionClient, ApiError } from '../src/api/session.ts'
import { sameOriginUrl } from '../src/api/sameOrigin.ts'
import type { SessionRuntime } from '../src/api/session.ts'
import type { OwnUser } from '../src/api/types.ts'

const user: OwnUser = { id: 'user-a', version: 1, nombre: 'Cuenta de prueba', email: 'qa@example.invalid', telefono: '+525500000001', email_verified: true, phone_verified: false, memberships: [] }

test('session and registration can send credentials only to the portal origin', () => {
  const origin = 'https://portal.example.test'
  assert.equal(sameOriginUrl('/api/v1/auth/register/', origin), `${origin}/api/v1/auth/register/`)
  for (const url of ['https://api.example.test/register/', '//api.example.test/register/', 'http://portal.example.test/register/',
    'https://invitado@portal.example.test/register/', 'http://[']) {
    assert.throws(() => sameOriginUrl(url, origin), ApiError)
  }
})
function ok(data: unknown, status = 200) { return new Response(status === 204 ? null : JSON.stringify({ success: true, data }), { status }) }
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((done) => { resolve = done }); return { promise, resolve } }
function setup() {
  let now = 10_000_000
  const calls: { path: string; init?: RequestInit }[] = []
  const saved = new Map<string, number>()
  const notifications: unknown[] = []
  let handler: ((path: string, init?: RequestInit) => Promise<Response>) | undefined
  let lockTail = Promise.resolve()
  const runtime: SessionRuntime = {
    fetcher: async (input, init) => {
      const path = String(input).replace('/api/v1', '')
      calls.push({ path, init })
      if (handler) return handler(path, init)
      if (path === '/auth/login/' || path === '/auth/refresh/') return ok({ access_token: 'memory-token', session_id: 'session-a', expires_in: 900, user })
      if (path === '/auth/me/') return ok(user)
      if (path === '/auth/reauthenticate/') return ok({ authenticated_at: '2026-12-02T12:00:00Z', valid_until: '2026-12-02T12:05:00Z' })
      return ok(null, 204)
    },
    lock: (work) => { const next = lockTail.then(work); lockTail = next.then(() => undefined, () => undefined); return next },
    csrf: async () => 'csrf-cookie', deviceId: () => '4469070e-60b7-414e-a036-dcd9eb6feafe', now: () => now,
    readActivity: (id) => saved.get(id), writeActivity: (id, at) => { saved.set(id, at) }, notify: (event) => { notifications.push(event) },
  }
  const client = new SessionClient('/api/v1', runtime)
  return { client, calls, saved, notifications, runtime, advance: (ms: number) => { now += ms }, intercept: (value: typeof handler) => { handler = value } }
}

test('WEB login sends CSRF, canonical device and same-origin cookie policy; fetches own memberships', async () => {
  const { client, calls, saved } = setup()
  await client.login('qa@example.invalid', 'example-password')
  assert.equal(client.getSnapshot().phase, 'authenticated')
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { identifier: 'qa@example.invalid', password: 'example-password', client_type: 'WEB', device_id: '4469070e-60b7-414e-a036-dcd9eb6feafe', device_name: 'Portal web' })
  assert.equal(new Headers(calls[0].init?.headers).get('X-CSRFToken'), 'csrf-cookie')
  assert.equal(calls[0].init?.credentials, 'same-origin')
  assert.equal(calls[0].init?.cache, 'no-store')
  assert.equal(new Headers(calls[1].init?.headers).get('Authorization'), 'Bearer memory-token')
  assert.deepEqual([...saved.keys()], ['session-a'])
})
test('binary downloads use the authenticated API, reject foreign paths and add CSRF for POST', async () => {
  const { client, calls, intercept } = setup()
  await client.login('qa', 'password')
  intercept(async () => new Response('binary', { headers: { 'Content-Type': 'application/octet-stream' } }))
  const blob = await client.requestBlob('/ranches/example/exports/result/download/part:token/')
  assert.equal(await blob.text(), 'binary')
  await client.requestBlob('/ranches/example/imports/template/', { method: 'POST', body: {} })
  const [download, template] = calls.slice(-2)
  assert.equal(new Headers(download.init?.headers).get('Authorization'), 'Bearer memory-token')
  assert.equal(download.init?.redirect, 'error')
  assert.equal(new Headers(template.init?.headers).get('X-CSRFToken'), 'csrf-cookie')
  assert.equal(template.init?.body, '{}')
  const length = calls.length
  for (const path of ['//example.invalid/payload/', 'https://example.invalid/payload/', '/../outside/', '/%2e%2e/outside/']) {
    await assert.rejects(client.requestBlob(path), ApiError)
  }
  assert.equal(calls.length, length)
})
test('multipart uploads preserve the form and let fetch set the boundary', async () => {
  const { client, calls } = setup()
  await client.login('qa', 'password')
  const form = new FormData()
  form.append('file', new Blob(['contents']), 'template.xlsx')
  await client.request('/ranches/example/imports/', { method: 'POST', body: form })
  const init = calls.at(-1)?.init
  assert.equal(init?.body, form)
  assert.equal(new Headers(init?.headers).get('Content-Type'), null)
  assert.equal(new Headers(init?.headers).get('X-CSRFToken'), 'csrf-cookie')
})
test('StrictMode startup coalesces refresh and does not extend user activity', async () => {
  const { client, calls, saved } = setup()
  saved.set('session-a', 10_000_000)
  await Promise.all([client.restore(), client.restore(), client.restore()])
  assert.equal(calls.filter((call) => call.path === '/auth/refresh/').length, 1)
  assert.equal(saved.get('session-a'), 10_000_000)
})
test('demo link checks for an existing session and exchanges a guest code once with CSRF', async () => {
  const { client, calls, saved, intercept } = setup()
  const code = 'a'.repeat(43)
  intercept(async (path) => {
    if (path === '/auth/refresh/') return new Response(null, { status: 401 })
    if (path === '/auth/demo-access/') return ok({ access_token: 'demo-token', session_id: 'demo-session', expires_in: 120, user })
    return ok(user)
  })
  await Promise.all([client.restore(code), client.restore()])
  assert.equal(client.getSnapshot().phase, 'authenticated')
  assert.deepEqual(calls.map(({ path }) => path), ['/auth/refresh/', '/auth/demo-access/', '/auth/me/'])
  assert.deepEqual(JSON.parse(String(calls[1].init?.body)), { code, device_id: '4469070e-60b7-414e-a036-dcd9eb6feafe' })
  assert.equal(new Headers(calls[1].init?.headers).get('X-CSRFToken'), 'csrf-cookie')
  assert.equal(calls[1].init?.credentials, 'same-origin')
  assert.equal(new Headers(calls[2].init?.headers).get('Authorization'), 'Bearer demo-token')
  assert.deepEqual([...saved.keys()], ['demo-session'])
})
test('demo link preserves a session restored from cookies', async () => {
  const { client, calls, saved } = setup()
  saved.set('session-a', 10_000_000)
  await client.restore('a'.repeat(43))
  assert.equal(client.getSnapshot().phase, 'authenticated')
  assert.deepEqual(calls.map(({ path }) => path), ['/auth/refresh/', '/auth/me/'])
})
test('demo link returns to login with a notice when malformed or rejected', async () => {
  for (const code of ['bad-format', 'a'.repeat(43)]) {
    const { client, calls, intercept } = setup()
    intercept(async () => new Response(null, { status: 401 }))
    await client.restore(code)
    const session = client.getSnapshot()
    assert.equal(session.phase, 'guest')
    assert.match(session.notice || '', /enlace vigente/)
    assert.equal(calls.filter(({ path }) => path === '/auth/demo-access/').length, code.length === 43 ? 1 : 0)
  }
})
test('restoring a session without a known activity deadline locks it', async () => {
  const { client } = setup()
  await client.restore()
  assert.equal(client.getSnapshot().phase, 'locked')
})
test('parallel reads share exactly one token rotation', async () => {
  const { client, calls, advance } = setup()
  await client.login('qa', 'password'); advance(15 * 60_000)
  await Promise.all([client.request('/ranches/'), client.request('/invitations/'), client.request('/auth/me/')])
  assert.equal(calls.filter((call) => call.path === '/auth/refresh/').length, 1)
})
test('a lost refresh response is never retried automatically', async () => {
  const { client, calls, advance, intercept } = setup()
  await client.login('qa', 'password'); advance(15 * 60_000)
  intercept(async () => { throw new TypeError('connection lost after rotation') })
  await assert.rejects(client.request('/ranches/'), ApiError)
  await assert.rejects(client.request('/ranches/'), ApiError)
  assert.equal(client.getSnapshot().phase, 'locked')
  assert.equal(calls.filter((call) => call.path === '/auth/refresh/').length, 1)
})
test('background reads and refresh do not postpone the thirty minute lock', async () => {
  const { client, advance } = setup()
  await client.login('qa', 'password'); advance(20 * 60_000)
  await client.request('/ranches/'); advance(10 * 60_000); client.tick()
  assert.equal(client.getSnapshot().phase, 'locked')
})
test('acknowledged human activity extends inactivity; failed activity does not', async () => {
  const good = setup(); await good.client.login('qa', 'password'); good.advance(20 * 60_000)
  await good.client.userActivity(); good.advance(20 * 60_000); good.client.tick()
  assert.equal(good.client.getSnapshot().phase, 'authenticated')
  const bad = setup(); await bad.client.login('qa', 'password'); bad.advance(20 * 60_000)
  bad.intercept(async () => { throw new TypeError('offline') }); await bad.client.userActivity(); bad.advance(10 * 60_000); bad.client.tick()
  assert.equal(bad.client.getSnapshot().phase, 'locked')
})
test('a response arriving after cross-tab logout cannot return protected data', async () => {
  const { client, intercept } = setup(); await client.login('qa', 'password')
  const response = deferred<Response>(); intercept(() => response.promise)
  const work = client.request('/ranches/'); await new Promise((done) => setTimeout(done, 0))
  client.receive({ type: 'logout' }); response.resolve(ok([{ private: true }]))
  await assert.rejects(work, ApiError)
  assert.equal(client.getSnapshot().phase, 'guest')
  assert.equal(client.getSnapshot().user, undefined)
})
test('401 business responses lock the session without replaying a write', async () => {
  const { client, intercept, calls } = setup(); await client.login('qa', 'password')
  intercept(async () => new Response(JSON.stringify({ success: false }), { status: 401 }))
  await assert.rejects(client.request('/invitations/x/accept/', { method: 'POST', body: { operation_id: 'one' } }), ApiError)
  assert.equal(client.getSnapshot().phase, 'locked')
  assert.equal(calls.filter((call) => call.path.includes('/accept/')).length, 1)
})
test('partial login requires verification and a successful own-profile reload unlocks it', async () => {
  const { client, intercept } = setup()
  intercept(async (path) => path === '/auth/login/' ? ok({ access_token: 'partial', session_id: 'session-a', expires_in: 900, user }) : ok({ ...user, email_verified: false }))
  await client.login('qa', 'password'); assert.equal(client.getSnapshot().phase, 'unverified')
  intercept(async () => ok(user)); await client.reloadUser(); assert.equal(client.getSnapshot().phase, 'authenticated')
})
test('server demo policy allows an unverified account without changing its contact flags', async () => {
  const { client, intercept } = setup()
  const demo = { ...user, email_verified: false, phone_verified: false, contact_verification_required: false }
  intercept(async (path) => path === '/auth/login/' || path === '/auth/refresh/' ? ok({ access_token: 'demo', session_id: 'session-a', expires_in: 900, user: demo }) : ok(demo))
  await client.login('qa', 'password')
  assert.equal(client.getSnapshot().phase, 'authenticated')
  assert.equal(client.getSnapshot().user!.email_verified, false)
  assert.equal(client.getSnapshot().user!.phone_verified, false)
  await client.reloadUser()
  assert.equal(client.getSnapshot().phase, 'authenticated')
  intercept(async () => ok({ ...demo, contact_verification_required: true }))
  await client.reloadUser()
  assert.equal(client.getSnapshot().phase, 'unverified')
})
test('demo policy preserves idle locking and requires reauthentication after restoration without activity', async () => {
  const { client, intercept } = setup()
  const demo = { ...user, email_verified: false, phone_verified: false, contact_verification_required: false }
  intercept(async (path) => path === '/auth/refresh/' ? ok({ access_token: 'demo', session_id: 'session-a', expires_in: 900, user: demo }) : ok(demo))
  await client.restore()
  assert.equal(client.getSnapshot().phase, 'locked')
})
test('version conflicts remain visible and are not retried automatically', async () => {
  const { client, intercept } = setup(); await client.login('qa', 'password')
  intercept(async () => new Response(JSON.stringify({ success: false }), { status: 409 }))
  await assert.rejects(client.request('/auth/me/', { method: 'PATCH', body: { base_version: 1, nombre: 'Nombre' } }), (error: unknown) => error instanceof ApiError && error.status === 409)
  assert.equal(client.getSnapshot().phase, 'authenticated')
})
test('logout clears memory and broadcasts only the event', async () => {
  const { client, notifications } = setup(); await client.login('qa', 'password'); await client.logout()
  assert.equal(client.getSnapshot().user, undefined)
  await assert.rejects(client.request('/ranches/'), ApiError)
  assert.deepEqual(notifications.at(-1), { type: 'logout' })
})
test('a failed startup cannot invalidate a new login waiting for the credential lock', async () => {
  const { client, intercept } = setup()
  const response = deferred<Response>()
  intercept(async (path) => path === '/auth/refresh/' ? response.promise : path === '/auth/login/' ? ok({ access_token: 'new', session_id: 'session-a', expires_in: 900, user }) : ok(user))
  const startup = client.restore(); await new Promise((done) => setTimeout(done, 0))
  const login = client.login('qa', 'password'); response.resolve(new Response('{}', { status: 401 }))
  await Promise.all([startup, login]); assert.equal(client.getSnapshot().phase, 'authenticated')
})
test('locked sessions reject reads and only explicit reauthentication opens a new data generation', async () => {
  const { client, advance, calls } = setup(); await client.login('qa', 'password')
  const before = client.getSnapshot().generation
  advance(30 * 60_000); client.tick()
  const count = calls.length
  await assert.rejects(client.request('/ranches/'), ApiError)
  assert.equal(calls.length, count)
  await client.userActivity()
  assert.equal(client.getSnapshot().phase, 'locked')
  await client.reauthenticate('password')
  assert.equal(client.getSnapshot().phase, 'authenticated')
  assert.notEqual(client.getSnapshot().generation, before)
})
test('activity broadcasts never unlock a locked tab', async () => {
  const { client, advance, saved } = setup(); await client.login('qa', 'password')
  advance(30 * 60_000); client.tick()
  saved.set('session-a', 11_800_000)
  client.receive({ type: 'activity', sessionId: 'session-a', at: 11_800_000 })
  assert.equal(client.getSnapshot().phase, 'locked')
})
test('CSRF bootstrap failure prevents sending credentials', async () => {
  const { client, runtime, calls } = setup()
  runtime.csrf = async () => { throw new ApiError(0, 'Cookies disabled') }
  await assert.rejects(client.login('qa', 'password'), ApiError)
  assert.equal(calls.length, 0)
})

const pendingChallenge = { challenge_id: '4469070e-60b7-414e-a036-dcd9eb6feafe', status: 'PENDING', expires_at: '2026-12-02T12:10:00Z' } as const

test('MFA login 202 exposes no principal or business access before confirmation', async () => {
  const { client, calls, intercept, notifications } = setup()
  intercept(async (path) => {
    if (path === '/auth/login/') return ok({ ...pendingChallenge, status: 'MFA_REQUIRED' }, 202)
    if (path === '/auth/mfa/verify/') return ok({ access_token: 'new-memory-token', session_id: 'session-a', expires_in: 900, user })
    if (path === '/auth/me/') return ok(user)
    throw new Error('Unexpected request')
  })
  await client.login('qa', 'password')
  assert.equal(client.getSnapshot().phase, 'mfa')
  assert.equal(client.getSnapshot().user, undefined)
  await assert.rejects(client.request('/ranches/'), ApiError)
  assert.deepEqual(calls.map(({ path }) => path), ['/auth/login/'])
  assert.deepEqual(notifications, [])
  await client.completeMfa('012345')
  assert.equal(client.getSnapshot().phase, 'authenticated')
  assert.equal(client.getSnapshot().mfaChallenge, undefined)
  assert.equal(calls[1].path, '/auth/mfa/verify/')
  assert.deepEqual(JSON.parse(String(calls[1].init?.body)), { challenge_id: pendingChallenge.challenge_id, code: '012345' })
  assert.equal(new Headers(calls[1].init?.headers).get('Authorization'), null)
  assert.equal(new Headers(calls[1].init?.headers).get('X-CSRFToken'), 'csrf-cookie')
  assert.equal(new Headers(calls[2].init?.headers).get('Authorization'), 'Bearer new-memory-token')
  await assert.rejects(client.completeMfa('012345'), ApiError)
})

test('a canceled MFA challenge cannot be reused by the client', async () => {
  const { client, calls, intercept } = setup()
  intercept(async () => ok({ ...pendingChallenge, status: 'MFA_REQUIRED' }, 202))
  await client.login('qa', 'password')
  client.cancelMfa()
  assert.equal(client.getSnapshot().phase, 'guest')
  await assert.rejects(client.completeMfa('012345'), ApiError)
  assert.equal(calls.length, 1)
})

test('recovery posts the public request and complete payload without creating a session', async () => {
  const { client, calls, intercept } = setup()
  intercept(async (path) => path === '/auth/recovery-requests/' ? ok(pendingChallenge, 202) : ok(null))
  const challenge = await client.requestRecovery('qa@example.invalid')
  assert.deepEqual(challenge, pendingChallenge)
  if (!challenge) throw new Error('Expected challenge')
  await client.completeRecovery(challenge, '012345', 'a new QA password', 'test-recovery-code')
  assert.deepEqual(calls.map(({ path }) => path), [
    '/auth/recovery-requests/',
    `/auth/recovery-requests/${pendingChallenge.challenge_id}/complete/`,
  ])
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { identifier: 'qa@example.invalid' })
  assert.deepEqual(JSON.parse(String(calls[1].init?.body)), { code: '012345', new_password: 'a new QA password', recovery_code: 'test-recovery-code' })
  assert.equal(new Headers(calls[1].init?.headers).get('Authorization'), null)
  assert.equal(client.getSnapshot().user, undefined)
})

test('confirmed recovery clears the authenticated context and rejects outstanding protected data', async () => {
  const { client, intercept } = setup()
  await client.login('qa', 'password')
  const generation = client.getSnapshot().generation
  const response = deferred<Response>()
  const started = deferred<void>()
  intercept(async (path) => {
    if (path === '/auth/me/') { started.resolve(); return response.promise }
    return ok(null)
  })
  const protectedRead = client.request('/auth/me/')
  await started.promise
  const rejected = assert.rejects(protectedRead, ApiError)
  await client.completeRecovery(pendingChallenge, '012345', 'a new QA password')
  response.resolve(ok(user))
  await rejected
  assert.equal(client.getSnapshot().phase, 'guest')
  assert.equal(client.getSnapshot().user, undefined)
  assert.notEqual(client.getSnapshot().generation, generation)
})

test('logout-all sends the reauthenticated request without a device selector', async () => {
  const { client, calls } = setup()
  await client.login('qa', 'password')
  await client.reauthenticate('password')
  await client.logout(true)
  const command = calls.at(-1)
  assert.equal(command?.path, '/auth/logout-all/')
  assert.equal(command?.init?.method, 'POST')
  assert.deepEqual(JSON.parse(String(command?.init?.body)), {})
  assert.equal(client.getSnapshot().phase, 'guest')
})

test('contact change reloads the profile only after confirmation and submits only the requested contact and code', async () => {
  const { client, calls, intercept } = setup()
  await client.login('qa', 'password')
  const newEmail = 'changed@example.invalid'
  intercept(async (path) => {
    if (path === '/auth/contact-changes/') return ok(pendingChallenge, 202)
    if (path === '/auth/me/') return ok({ ...user, email: newEmail })
    return ok(null)
  })
  const challenge = await client.requestContactChange('EMAIL', newEmail)
  assert.equal(client.getSnapshot().user?.email, user.email)
  await client.confirmContactChange(challenge, '012345')
  await client.reloadUser()
  assert.equal(client.getSnapshot().user?.email, newEmail)
  assert.deepEqual(calls.slice(-3).map(({ path }) => path), [
    '/auth/contact-changes/',
    `/auth/verifications/${pendingChallenge.challenge_id}/confirm/`,
    '/auth/me/',
  ])
  assert.deepEqual(JSON.parse(String(calls[2].init?.body)), { kind: 'EMAIL', new_value: newEmail })
  assert.deepEqual(JSON.parse(String(calls[3].init?.body)), { code: '012345' })
})

test('reauthentication carries an entered OTP and confirmed password change revokes the local session', async () => {
  const { client, calls, intercept, notifications } = setup()
  await client.login('qa', 'password')
  await client.reauthenticate('password', '012345')
  assert.deepEqual(JSON.parse(String(calls[2].init?.body)), { password: 'password', totp_code: '012345' })
  intercept(async () => ok(null))
  await client.changePassword('password', 'a new QA password')
  assert.equal(calls.at(-1)?.path, '/auth/password-changes/')
  assert.deepEqual(JSON.parse(String(calls.at(-1)?.init?.body)), { current_password: 'password', new_password: 'a new QA password' })
  assert.deepEqual(notifications.at(-1), { type: 'logout' })
  assert.equal(client.getSnapshot().phase, 'guest')
})

test('unavailable security endpoints return an actionable error without exposing API details', async () => {
  const { client, intercept } = setup()
  intercept(async () => new Response('not found', { status: 404 }))
  await assert.rejects(client.requestRecovery('qa@example.invalid'), (error: unknown) =>
    error instanceof ApiError && error.status === 404 && /no está disponible/.test(error.message))
  assert.equal(client.getSnapshot().user, undefined)
})
