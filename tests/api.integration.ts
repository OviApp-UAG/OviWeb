// Opt-in: use only a disposable local PostgreSQL fixture with synthetic contacts.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { SessionClient, ApiError } from '../src/api/session.ts'
import type { SessionRuntime } from '../src/api/session.ts'
import type { AnimalData, GenealogyData, InvitationData, InventoryData, OwnUser, RanchData } from '../src/api/types.ts'

const origin = process.env.OVI_WEB_TEST_ORIGIN || 'http://127.0.0.1:5173'
const identifier = process.env.OVI_WEB_TEST_IDENTIFIER || ''
const password = process.env.OVI_WEB_TEST_PASSWORD || ''
assert.equal(new URL(origin).hostname, '127.0.0.1', 'This fixture must run locally')
assert.ok(identifier.endsWith('@example.invalid') && password, 'Supply synthetic OVI_WEB_TEST_IDENTIFIER and OVI_WEB_TEST_PASSWORD')

test('OviWeb client → Vite proxy → Django → PostgreSQL', async (t) => {
  const cookies = new Map<string, string>()
  const cookieHeaders: string[] = []
  const activity = new Map<string, number>()
  let clock = Date.now()
  const fetcher: typeof fetch = async (input, init) => {
    const headers = new Headers(init?.headers)
    headers.set('Cookie', [...cookies].map(([key, value]) => `${key}=${value}`).join('; '))
    if (init?.method && init.method !== 'GET') headers.set('Origin', origin)
    const response = await fetch(new URL(String(input), origin), { ...init, headers })
    for (const cookie of response.headers.getSetCookie()) {
      cookieHeaders.push(cookie)
      const [pair] = cookie.split(';'); const index = pair.indexOf('=')
      if (/Max-Age=0(?:;|$)/i.test(cookie)) cookies.delete(pair.slice(0, index))
      else cookies.set(pair.slice(0, index), pair.slice(index + 1).replace(/^"|"$/g, ''))
    }
    return response
  }
  const runtime: SessionRuntime = { fetcher, lock: (work) => work(), csrf: async () => { if (!cookies.get('csrftoken')) { const response = await fetcher('/api/csrf/'); assert.equal(response.status, 200) } return cookies.get('csrftoken') || '' }, deviceId: () => 'a59512d6-315b-463f-b3d6-bee05a8d660e', now: () => clock, readActivity: (id) => activity.get(id), writeActivity: (id, at) => { activity.set(id, at) }, notify: () => {} }
  const client = new SessionClient('/api/v1', runtime)
  let ranch: RanchData
  let animal: AnimalData
  let profile: OwnUser
  await t.test('WEB login sets a scoped HttpOnly refresh cookie and loads the own profile', async () => {
    await client.login(identifier, password)
    assert.equal(client.getSnapshot().phase, 'authenticated')
    profile = client.getSnapshot().user!
    assert.equal(profile.email, identifier)
    assert.ok(cookieHeaders.some((header) => header.startsWith('ovi_refresh_token=') && /HttpOnly/i.test(header) && /Path=\/api\/v1\/auth\//i.test(header)))
    assert.ok(profile.memberships.length > 0)
  })
  await t.test('authorized ranches use the documented pagination envelope', async () => {
    const result = await client.request<RanchData[]>('/ranches/?page=1&page_size=25&nombre=QA')
    assert.equal(result.meta.pagination?.page, 1)
    assert.ok(result.meta.pagination!.total_items > 0)
    for (const candidate of result.data) {
      const list = await client.request<AnimalData[]>(`/ranches/${candidate.id}/animals/?page_size=1`)
      if (list.data.length) { ranch = candidate; break }
    }
    assert.ok(ranch, 'Seed an authorized ranch with an animal')
  })
  await t.test('inventory totals and animal list agree for the selected ranch', async () => {
    const inventory = await client.request<InventoryData>(`/ranches/${ranch.id}/inventory/`)
    const list = await client.request<AnimalData[]>(`/ranches/${ranch.id}/animals/?page=1&page_size=25`)
    assert.equal(inventory.data.vivos, list.meta.pagination?.total_items)
    assert.ok(Array.isArray(inventory.data.muertos))
    animal = list.data[0]; assert.ok(animal)
  })
  await t.test('genealogy returns accessible nodes and the qualification notice', async () => {
    const result = await client.request<GenealogyData>(`/ranches/${ranch.id}/animals/${animal.id}/genealogy/`)
    assert.ok(result.data.aviso)
    assert.ok(Array.isArray(result.data.nodos) && Array.isArray(result.data.vinculos))
  })
  await t.test('a historical cut and folio filter are accepted', async () => {
    const historical = await client.request<InventoryData>(`/ranches/${ranch.id}/inventory/?fecha_corte=2026-10-01`)
    assert.equal(historical.data.corte, '2026-10-01')
    const result = await client.request<AnimalData[]>(`/ranches/${ranch.id}/animals/?folio=${encodeURIComponent(animal.folio!)}`)
    assert.ok(result.data.some((row) => row.id === animal.id))
  })
  await t.test('unauthorized ranches cannot be read', async () => {
    await assert.rejects(client.request(`/ranches/${randomUUID()}/animals/`), (error: unknown) => error instanceof ApiError && [403, 404].includes(error.status))
  })
  await t.test('profile editing enforces versions and preserves the current session', async () => {
    const body = { nombre: 'Nombre sintético web', base_version: profile.version }
    const updated = await client.request<OwnUser>('/auth/me/', { method: 'PATCH', body })
    assert.equal(updated.data.nombre, body.nombre)
    await assert.rejects(client.request('/auth/me/', { method: 'PATCH', body }), (error: unknown) => error instanceof ApiError && error.status === 409)
    await client.request('/auth/me/', { method: 'PATCH', body: { nombre: profile.nombre, base_version: updated.data.version } })
    await client.reloadUser()
  })
  await t.test('received invitation acceptance is idempotent and updates memberships', async () => {
    const inbox = await client.request<InvitationData[]>('/invitations/?page=1&page_size=25')
    const row = inbox.data.find((item) => item.status === 'PENDING'); assert.ok(row, 'Seed one pending invitation for the synthetic account')
    const body = { operation_id: randomUUID(), base_version: row.version }
    await client.request(`/invitations/${row.id}/accept/`, { method: 'POST', body })
    await client.request(`/invitations/${row.id}/accept/`, { method: 'POST', body })
    await client.reloadUser()
    assert.ok(client.getSnapshot().user!.memberships.some((membership) => membership.scope_id === row.ranch_id))
  })
  await t.test('refresh rotates the cookie without extending user activity', async () => {
    const before = cookies.get('ovi_refresh_token'); const at = [...activity.values()][0]
    clock += 15 * 60_000
    await client.request('/auth/me/')
    assert.notEqual(cookies.get('ovi_refresh_token'), before)
    assert.equal([...activity.values()][0], at)
  })
  await t.test('explicit activity is acknowledged by the WEB endpoint', async () => {
    await client.userActivity()
    assert.equal([...activity.values()][0], clock)
  })
  await t.test('reauthentication permits closing all sessions', async () => {
    await client.reauthenticate(password); await client.logout(true)
    assert.equal(client.getSnapshot().phase, 'guest')
    assert.equal(cookies.has('ovi_refresh_token'), false)
  })
})
