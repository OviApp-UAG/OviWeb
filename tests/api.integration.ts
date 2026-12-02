import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { ApiError, SessionClient } from '../src/api/session.ts'
import type { SessionRuntime } from '../src/api/session.ts'
import type { OwnUser, RanchData } from '../src/api/types.ts'
import { associationSelection } from '../src/features/association/activeAssociation.ts'
import { confirmedAffiliationResolution, findRequest, requestDecision, requestsPath } from '../src/pages/Requests/affiliationRequests.ts'
import type { AffiliationRequest, AffiliationResolution } from '../src/pages/Requests/affiliationRequests.ts'
import { birthTimeAuditPath, confirmsCorrection, correctionListPath, correctionResolution, reloadCorrection, reviewedBirthTime } from '../src/pages/Requests/correctionRequests.ts'
import type { BirthAuditEvent, CorrectionRequest } from '../src/pages/Requests/correctionRequests.ts'

const origin = new URL(process.env.OVI_WEB_TEST_ORIGIN || 'http://127.0.0.1:5173')
assert.equal(origin.hostname, '127.0.0.1', 'The Vite proxy for this fixture must run on loopback')
assert.equal(origin.protocol, 'http:')
assert.equal(process.env.OVI_WEB_TEST_CONFIRM_DISPOSABLE, '1', 'Confirm a disposable local PostgreSQL fixture before writing test data')

type Credentials = { email: string; identifier: string; password: string }
type SharedRanch = RanchData & { affiliation: { id: string; association_id: string; status: string } }
type TeamMember = { id: string; user_id: string; profile: string; status: string; version: number; ranch_ids: string[]; permissions: string[] }
type Invitation = { id: string; association_id: string; status: string; version: number; profile: string; ranch_ids: string[]; permissions: string[] }
type Archive = { affiliation: { id: string; association_id: string; ranch_id: string; status: string }; snapshot_at: string }
type Indicator = { codigo: string; valor: number | null; formula: string; fecha_corte: string; calculation_version: number; definition_version: string }

function credentials(email: string | undefined, password: string | undefined, phone?: string): Credentials {
  assert.ok(email && /@[^@\s]+\.(?:invalid|test)$/i.test(email) && password, 'Use a synthetic .test or .invalid account and supply its password in the test environment')
  assert.ok(!phone || /^\+[1-9]\d{7,14}$/.test(phone), 'Use an E.164 synthetic phone for a phone login')
  return { email, identifier: phone || email, password }
}

function webRuntime() {
  const cookies = new Map<string, { value: string; path: string }>()
  const activity = new Map<string, number>()
  const deviceId = randomUUID()
  let clock = Date.now()
  let scopedRefreshCookie = false

  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(String(input), origin)
    assert.equal(url.origin, origin.origin)
    const headers = new Headers(init?.headers)
    const visible = [...cookies].filter(([, cookie]) => url.pathname === cookie.path ||
      url.pathname.startsWith(cookie.path.endsWith('/') ? cookie.path : `${cookie.path}/`))
    headers.set('Cookie', visible.map(([key, cookie]) => `${key}=${cookie.value}`).join('; '))
    if (init?.method && init.method !== 'GET') headers.set('Origin', origin.origin)
    const response = await fetch(url, { ...init, headers, redirect: 'error', signal: init?.signal ?? AbortSignal.timeout(12000) })
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';')
      const index = pair.indexOf('=')
      const key = pair.slice(0, index)
      if (/Max-Age=0(?:;|$)/i.test(cookie)) cookies.delete(key)
      else {
        const cookiePath = /;\s*Path=([^;]+)/i.exec(cookie)?.[1] ?? '/'
        cookies.set(key, { value: pair.slice(index + 1).replace(/^"|"$/g, ''), path: cookiePath })
        if (key === 'ovi_refresh_token') scopedRefreshCookie = /;\s*HttpOnly(?:;|$)/i.test(cookie) && /;\s*Path=\/api\/v1\/auth\//i.test(cookie)
      }
    }
    return response
  }

  const runtime: SessionRuntime = {
    fetcher,
    lock: (work) => work(),
    csrf: async () => {
      if (!cookies.get('csrftoken')) assert.equal((await fetcher('/api/csrf/')).status, 200)
      const token = cookies.get('csrftoken')?.value
      assert.ok(token, 'The Vite CSRF bootstrap must set a cookie')
      return token
    },
    deviceId: () => deviceId,
    now: () => clock,
    readActivity: (id) => activity.get(id),
    writeActivity: (id, at) => { activity.set(id, at) },
    notify: () => {},
  }

  return {
    runtime,
    client: new SessionClient('/api/v1', runtime),
    cookies,
    usesScopedRefreshCookie: () => scopedRefreshCookie,
    lastActivity: () => [...activity.values()].at(-1),
    advance: (milliseconds: number) => { clock += milliseconds },
  }
}

function denied(error: unknown) {
  return error instanceof ApiError && [403, 404].includes(error.status)
}

test('OviWeb SessionClient through the Vite proxy and consolidated OviAPI', async (t) => {
  const adminCredentials = credentials(process.env.OVI_WEB_TEST_IDENTIFIER, process.env.OVI_WEB_TEST_PASSWORD, process.env.OVI_WEB_TEST_LOGIN_PHONE)
  const adminSession = webRuntime()
  const { client } = adminSession
  const withoutCsrf = await fetch(new URL('/api/v1/auth/login/', origin), {
    method: 'POST',
    headers: { Origin: origin.origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_type: 'WEB' }),
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  })
  assert.equal(withoutCsrf.status, 403, 'An initial WEB login must require CSRF')
  await client.login(adminCredentials.identifier, adminCredentials.password)
  const { phase, user: profile } = client.getSnapshot()
  assert.equal(phase, 'authenticated')
  assert.ok(profile)
  assert.equal(profile.email, adminCredentials.email)
  assert.ok(adminSession.usesScopedRefreshCookie())
  const { choices: associations } = associationSelection(profile.memberships, undefined)
  const north = associations.find((item) => item.name === 'Asociación DEMO Sierra')
  const south = associations.find((item) => item.name === 'Asociación DEMO Valle')
  const own = profile.memberships.find((item) => item.scope_type === 'RANCH' && item.profile === 'OWNER')
  assert.ok(own && north && south, 'Seed the two DEMO associations and the independent ranch for the synthetic account')
  const base = `/associations/${north.id}`

  const directory = (association: string, query = 'page=1&page_size=25') =>
    client.request<SharedRanch[]>(`/associations/${association}/ranches/?${query}`)
  const northDirectory = await directory(north.id)
  const southDirectory = await directory(south.id)
  const shared = northDirectory.data.find((ranch) => ranch.nombre === 'Rancho DEMO La Sierra')
  const valley = southDirectory.data.find((ranch) => ranch.nombre === 'Rancho DEMO El Valle')
  assert.ok(shared && valley, 'The seed must provide an active shared ranch in each institution')

  await t.test('dashboard sources, paginated search and institution switching exclude the independent ranch and private fields', async () => {
    assert.equal(associationSelection(profile.memberships, north.id).active?.id, north.id)
    assert.equal(associationSelection(profile.memberships, south.id).active?.id, south.id)
    assert.equal(associationSelection(profile.memberships, north.id, own.scope_id).active, undefined)
    const search = await directory(north.id, 'page=1&page_size=1&nombre=La+Sierra&affiliation_status=ACTIVE')
    assert.equal(search.meta.pagination?.page, 1)
    assert.equal(search.meta.pagination?.total_items, 1)
    assert.deepEqual(search.data.map((ranch) => ranch.id), [shared.id])
    for (const [association, result] of [[north, northDirectory], [south, southDirectory]] as const) {
      for (const row of result.data) {
        assert.equal(row.affiliation.association_id, association.id)
        assert.notEqual(row.id, own.scope_id)
        assert.ok(['ACTIVE', 'WITHDRAWAL_PENDING'].includes(row.affiliation.status))
        for (const field of ['direccion', 'latitude', 'longitude']) assert.equal(Object.hasOwn(row, field), false)
      }
    }
    await assert.rejects(directory(randomUUID()), denied)
    const requests = await client.request<AffiliationRequest[]>(requestsPath(north.id, 1, 1, 'PENDING'))
    assert.ok(requests.meta.pagination && requests.meta.pagination.total_items >= 2)
    assert.equal(requests.data[0]?.association_id, north.id)
  })

  await t.test('the active ranch has institutional indicator data and rejects the wrong institution or a ranch-owner grant', async () => {
    const indicatorPath = (association: string, ranch: string) =>
      `/associations/${association}/ranches/${ranch}/indicators/?codigos=INVENTARIO_VIVO_CORTE`
    const { data } = await client.request<Indicator[]>(indicatorPath(north.id, shared.id))
    assert.equal(data.length, 1)
    const indicator = data[0]
    assert.equal(indicator.codigo, 'INVENTARIO_VIVO_CORTE')
    assert.ok(indicator.valor !== null && indicator.valor >= 3)
    assert.ok(indicator.formula)
    assert.match(indicator.fecha_corte, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(Number.isSafeInteger(indicator.calculation_version))
    assert.equal(typeof indicator.definition_version, 'string')
    await assert.rejects(client.request(indicatorPath(south.id, shared.id)), denied)
    await assert.rejects(client.request(indicatorPath(north.id, own.scope_id)), denied)
    const cashPath = (association: string) =>
      `/associations/${association}/ranches/${shared.id}/reports/cash/?fecha_desde=${indicator.fecha_corte}&fecha_hasta=${indicator.fecha_corte}`
    const { data: cash } = await client.request<{ moneda: string; cobros_confirmados_mxn: string; pagos_confirmados_total_mxn: string; saldo_caja_mxn: string; is_net_profit: boolean }>(
      cashPath(north.id))
    assert.equal(cash.moneda, 'MXN')
    assert.equal(cash.is_net_profit, false)
    assert.ok(Math.abs(Number(cash.cobros_confirmados_mxn) - Number(cash.pagos_confirmados_total_mxn) - Number(cash.saldo_caja_mxn)) < 0.005)
    await assert.rejects(client.request(cashPath(south.id)), denied)
  })

  await t.test('the scoped birth correction presents the seed explanation and records the reviewed decision', async () => {
    const list = correctionListPath(north.id, { page: 1, status: 'PENDING', kind: 'BIRTH_CORRECTION', ranchId: shared.id })
    const { data: corrections } = await client.request<CorrectionRequest[]>(list)
    const initial = corrections.find((row) => row.kind === 'BIRTH_CORRECTION')
    assert.ok(initial && initial.kind === 'BIRTH_CORRECTION', 'Use a fresh seed with a pending institutional birth correction')
    assert.equal(initial.ranch_id, shared.id)
    assert.equal(initial.association_id, north.id)
    assert.ok(initial.madre_folio)
    assert.deepEqual(initial.evidence_ids, [])
    assert.ok(initial.sin_evidencia_motivo)
    const selected = await reloadCorrection(north.id, initial, (path) => client.request<CorrectionRequest[]>(path), AbortSignal.timeout(12000))
    assert.ok(selected?.kind === 'BIRTH_CORRECTION')
    assert.equal(selected.version, initial.version)
    const { data: audit } = await client.request<BirthAuditEvent[]>(birthTimeAuditPath(selected))
    const recordedTime = reviewedBirthTime(audit, selected)
    assert.ok(recordedTime && selected.birth_date)
    assert.equal(Date.parse(`${selected.birth_date}T${recordedTime}`), Date.parse(`${selected.birth_date}T17:00:00Z`))
    await assert.rejects(client.request(birthTimeAuditPath({ ...selected, association_id: south.id })), denied)
    const command = correctionResolution(north.id, selected)
    assert.ok(command.decisions.some((option) => option.value === 'APPROVE'))
    const operationId = randomUUID()
    const result = await client.request(command.path, { method: 'POST', body: {
      operation_id: operationId,
      base_version: selected.version,
      resource_version: command.resourceVersion,
      decision: 'APPROVE',
      motivo: 'Aprobación sintética de la corrección revisada en la integración.',
    } })
    assert.ok(confirmsCorrection(result, selected, operationId, 'APPROVE'))
    const { data: remaining } = await client.request<CorrectionRequest[]>(list)
    assert.ok(remaining.every((row) => row.id !== selected.id))
  })

  await t.test('affiliate approval and withdrawal accept the real receipt and update the directory and authorized archive', async () => {
    const { data: pending } = await client.request<AffiliationRequest[]>(requestsPath(north.id, 1, 25, 'PENDING'))
    const application = pending.find((row) => row.kind === 'AFFILIATION')
    const withdrawal = pending.find((row) => row.kind === 'WITHDRAWAL')
    assert.ok(application && withdrawal, 'Use a fresh seed with a pending application and withdrawal')
    for (const request of [application, withdrawal]) {
      const before = await findRequest(north.id, request.id, (path) => client.request<AffiliationRequest[]>(path), AbortSignal.timeout(12000))
      assert.equal(before?.kind, request.kind)
      assert.equal(before?.status, 'PENDING')
      const operationId = randomUUID()
      const command = requestDecision(north.id, request, 'APPROVE', 'Resolución sintética del escenario de integración.', operationId)
      const result = await client.request<AffiliationResolution>(command.path, { method: 'POST', body: command.body })
      assert.ok(confirmedAffiliationResolution(result, request, 'APPROVE', operationId))
      const { data: current } = await directory(north.id)
      assert.equal(current.some((row) => row.id === request.ranch_id), request.kind === 'AFFILIATION')
      if (request.kind === 'WITHDRAWAL') {
        const archivePath = (id: string) => `/associations/${id}/archives/${request.resource_id}/`
        const archive: Archive = (await client.request<Archive>(archivePath(north.id))).data
        assert.equal(archive.affiliation.id, request.resource_id)
        assert.equal(archive.affiliation.ranch_id, request.ranch_id)
        assert.equal(archive.affiliation.association_id, north.id)
        assert.equal(archive.affiliation.status, 'ENDED')
        assert.ok(Number.isFinite(Date.parse(archive.snapshot_at)))
        await assert.rejects(client.request(archivePath(south.id)), denied)
      }
    }
  })

  await t.test('team members and profile ceilings are available only under institutional management', async () => {
    const members = await client.request<TeamMember[]>(`${base}/members/?profile=ASSOCIATION_ADMIN&status=ACTIVE`)
    assert.equal(members.meta.pagination?.page, 1)
    const member = members.data.find((row) => row.user_id === profile.id)
    assert.ok(member?.permissions.includes('vinculo.manage_institutional_members'))
    const { data: profiles } = await client.request<{ code: string; version: string; permissions: string[] }[]>('/permission-profiles/')
    assert.ok(profiles.some((item) => item.code === 'EVALUATOR' && item.version === '1.1' && !item.permissions.includes('vinculo.manage_institutional_members')))
    await assert.rejects(client.request(`/associations/${randomUUID()}/members/`), denied)
  })

  const inviteeIdentifier = process.env.OVI_WEB_TEST_INVITEE_IDENTIFIER
  const inviteePassword = process.env.OVI_WEB_TEST_INVITEE_PASSWORD
  await t.test('a verified invitee without an institution cannot see its modules until accepting an institutional invitation', {
    skip: !inviteeIdentifier && !inviteePassword ? 'No independent verified synthetic invitee was supplied' : false,
  }, async () => {
    const inviteeCredentials = credentials(inviteeIdentifier, inviteePassword, process.env.OVI_WEB_TEST_INVITEE_LOGIN_PHONE)
    const invitee = webRuntime().client
    await invitee.login(inviteeCredentials.identifier, inviteeCredentials.password)
    const person = invitee.getSnapshot().user
    assert.equal(invitee.getSnapshot().phase, 'authenticated')
    assert.ok(person?.phone_verified && person.telefono && person.id !== profile.id, 'Use a separate verified synthetic account')
    assert.equal(person.email, inviteeCredentials.email)
    assert.equal(associationSelection(person.memberships, undefined).active, undefined)
    await assert.rejects(invitee.request(`${base}/ranches/`), denied)
    await assert.rejects(invitee.request(`${base}/affiliation-requests/`), denied)

    const sendId = randomUUID()
    const sent = await client.request<Invitation>(`${base}/member-invitations/`, {
      method: 'POST',
      body: { operation_id: sendId, telefono: person.telefono, profile: 'EVALUATOR', ranch_ids: [shared.id] },
    })
    assert.equal(sent.meta.receipt?.operation_id, sendId)
    assert.equal(sent.data.status, 'PENDING')
    assert.equal(sent.data.association_id, north.id)
    assert.deepEqual(sent.data.ranch_ids, [shared.id])
    const inbox = await invitee.request<Invitation[]>('/invitations/?page=1&page_size=25&status=PENDING')
    const received = inbox.data.find((row) => row.id === sent.data.id && row.association_id === north.id)
    assert.ok(received)
    const body = { operation_id: randomUUID(), base_version: received.version }
    const acceptPath = `/invitations/${received.id}/accept/`
    const accepted = (await invitee.request<{ invitation: Invitation; membership: TeamMember }>(acceptPath, { method: 'POST', body })).data
    assert.equal(accepted.invitation.status, 'ACCEPTED')
    assert.equal(accepted.membership.user_id, person.id)
    assert.ok(accepted.membership.permissions.every((permission) => received.permissions.includes(permission)))
    const repeated = await invitee.request<typeof accepted>(acceptPath, { method: 'POST', body })
    assert.equal(repeated.data.membership.id, accepted.membership.id)
    await invitee.reloadUser()
    assert.equal(associationSelection(invitee.getSnapshot().user?.memberships ?? [], undefined).active?.id, north.id)
    await assert.rejects(invitee.request(`${base}/members/`), denied)
    await assert.rejects(invitee.request(`/associations/${south.id}/ranches/`), denied)

    const memberPath = `${base}/members/${accepted.membership.id}`
    const assigned = await client.request<TeamMember>(`${memberPath}/assignments/`, {
      method: 'PATCH',
      body: {
        operation_id: randomUUID(), base_version: accepted.membership.version, ranch_ids: [],
        motivo: 'Retiro sintético de la asignación de este escenario.',
      },
    })
    assert.deepEqual(assigned.data.ranch_ids, [])
    assert.deepEqual(assigned.data.permissions, accepted.membership.permissions)
    const revoked = await client.request<TeamMember>(`${memberPath}/revoke/`, {
      method: 'POST',
      body: {
        operation_id: randomUUID(), base_version: assigned.data.version,
        motivo: 'Cierre sintético del vínculo creado por esta prueba.',
      },
    })
    assert.equal(revoked.data.status, 'REVOKED')
    await invitee.reloadUser()
    assert.equal(associationSelection(invitee.getSnapshot().user?.memberships ?? [], undefined).active, undefined)
    await assert.rejects(invitee.request(`${base}/ranches/`), denied)
    await invitee.logout()
  })

  await t.test('profile editing preserves the session and prevents a stale write', async () => {
    const body = { nombre: 'Nombre sintético web', base_version: profile.version }
    const updated = await client.request<OwnUser>('/auth/me/', { method: 'PATCH', body })
    try {
      assert.equal(updated.data.nombre, body.nombre)
      await assert.rejects(client.request('/auth/me/', { method: 'PATCH', body }),
        (error: unknown) => error instanceof ApiError && error.status === 409)
    } finally {
      await client.request('/auth/me/', { method: 'PATCH', body: { nombre: profile.nombre, base_version: updated.data.version } })
      await client.reloadUser()
    }
  })

  await t.test('restoration, inactivity and reauthentication honor the server session and cookie', async () => {
    const at = adminSession.lastActivity()
    const before = adminSession.cookies.get('ovi_refresh_token')?.value
    const restored = new SessionClient('/api/v1', adminSession.runtime)
    await restored.restore()
    assert.equal(restored.getSnapshot().phase, 'authenticated')
    assert.equal(restored.getSnapshot().user?.id, profile.id)
    const rotated = adminSession.cookies.get('ovi_refresh_token')?.value
    assert.ok(rotated && rotated !== before, 'Restoring must rotate the WEB refresh cookie')
    assert.equal(adminSession.lastActivity(), at)
    adminSession.advance(5 * 60_000)
    await restored.userActivity()
    assert.equal(adminSession.lastActivity(), adminSession.runtime.now())
    adminSession.advance(30 * 60_000)
    restored.tick()
    assert.equal(restored.getSnapshot().phase, 'locked')
    await assert.rejects(restored.request('/auth/me/'), (error: unknown) => error instanceof ApiError && error.status === 401)
    await restored.reauthenticate(adminCredentials.password)
    assert.equal(restored.getSnapshot().phase, 'authenticated')
    await restored.logout(true)
    assert.equal(restored.getSnapshot().phase, 'guest')
    assert.equal(adminSession.cookies.has('ovi_refresh_token'), false)
  })
})
