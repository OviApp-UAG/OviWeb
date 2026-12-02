import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { offlineDownloads, type OfflineManifest } from '../src/api/offlineDownloads.ts'
import { ApiError, SessionClient } from '../src/api/session.ts'

const deviceId = '01647fbf-117e-4606-a97a-7eb54a65bca8'
const ranchId = '1738148b-1f27-48b8-bab8-277980112f81'
const authorizationId = 'dd48cf66-8cb4-4990-b8a1-a95c79902e81'
const downloadId = '921353f0-7c43-4488-979b-bbc47da5daaf'
const prepareId = '8f2ec0e5-d53a-4bdd-88f7-cafa45ce204f'
const confirmationId = '5b772b1b-21ea-4511-b758-3b38177b04f1'
const userId = 'a830b687-1efe-4e96-ac5b-585db035d690'
const section = 'INVENTORY'
const content = ' [ { "folio": "ñ-01" } ]\n'
const sha256 = createHash('sha256').update(content, 'utf8').digest('hex')
const authorization = {
  id: authorizationId, account_id: userId, device_id: deviceId, scopes: [ranchId],
  effective_permissions: { [ranchId]: ['animal.read'] }, server_reference_at: '2026-12-02T12:00:00Z',
  issued_at: '2026-12-02T12:00:00Z', expires_at: '2026-12-09T12:00:00Z',
}
const manifest: OfflineManifest = {
  download_id: downloadId, schema_version: '1.0', ranch_id: ranchId, authorization_id: authorizationId,
  as_of: '2026-12-02T12:00:00Z', offline_expires_at: '2026-12-09T12:00:00Z',
  selection: { sections: [section], include_photos: false }, coverage: {}, counts: {},
  parts: [{ part_number: 1, size_bytes: Buffer.byteLength(content), record_count: 1, sha256 }],
  files: [], size_bytes: Buffer.byteLength(content),
}
const preparation = {
  operation_id: prepareId, authorization_id: authorizationId, device_id: deviceId, ranch_id: ranchId,
  sections: [section], include_photos: false,
}
const manifestPath = `/offline/downloads/${downloadId}/`

function ok(data: unknown, status = 200) {
  return Response.json({ success: true, data, meta: {} }, { status })
}

async function setup(respond: (path: string) => Response) {
  const calls: { path: string; init?: RequestInit }[] = []
  const user = { id: userId, nombre: 'Cuenta QA' }
  const client = new SessionClient('/api/v1', {
    fetcher: async (input, init) => {
      const path = String(input).replace('/api/v1', '')
      if (path === '/auth/login/') return ok({ user, access_token: 'qa-token', expires_in: 900, session_id: 'qa-session' })
      if (path === '/auth/me/') return ok({ ...user, phone_verified: true, memberships: [] })
      calls.push({ path, init })
      return respond(path)
    },
    csrf: async () => 'qa-csrf', deviceId: () => deviceId, lock: (work) => work(),
    now: () => 1_000_000, readActivity: () => undefined, writeActivity: () => {}, notify: () => {},
  })
  await client.login('qa@example.invalid', 'qa-password')
  return { calls, downloads: offlineDownloads(client) }
}

test('offline transport uses the documented versioned API, bodies and authenticated requests', async () => {
  const { calls, downloads } = await setup((path) => {
    if (path === '/sync/authorization/') return ok(authorization, 201)
    if (path === '/offline/downloads/') return ok(manifest, 201)
    if (path === `${manifestPath}parts/1/`) return new Response(content, { headers: { 'Content-Type': 'application/json' } })
    return ok(manifest)
  })
  const { signal } = new AbortController()
  const requested = { device_id: deviceId, ranch_ids: [ranchId], sections: [section] }
  assert.deepEqual((await downloads.authorize(requested, signal)).data, authorization)
  assert.deepEqual((await downloads.prepare(preparation, signal)).data, manifest)
  assert.deepEqual((await downloads.manifest(downloadId, signal)).data, manifest)
  const part = await downloads.part(manifest, 1, signal)
  assert.equal(await part.blob.text(), content)
  assert.deepEqual(part.json, [{ folio: 'ñ-01' }])
  assert.deepEqual((await downloads.confirm(downloadId, confirmationId, signal)).data, manifest)

  assert.deepEqual(calls.map(({ path, init }) => [path, init?.method]), [
    ['/sync/authorization/', 'POST'], ['/offline/downloads/', 'POST'], [manifestPath, 'GET'],
    [`${manifestPath}parts/1/`, 'GET'], [`${manifestPath}confirm/`, 'POST'],
  ])
  assert.deepEqual(calls.map(({ init }) => init?.body && JSON.parse(String(init.body))), [
    requested, preparation, undefined, undefined, { operation_id: confirmationId },
  ])
  for (const { init } of calls) {
    const headers = new Headers(init?.headers)
    assert.equal(headers.get('Authorization'), 'Bearer qa-token')
    assert.equal(headers.get('X-CSRFToken'), init?.method === 'POST' ? 'qa-csrf' : null)
    assert.equal(init?.signal, signal)
    assert.equal(init?.cache, 'no-store')
  }
})

test('part transfer accepts only declared numbers and validates the unaltered file bytes', async () => {
  const { calls, downloads } = await setup(() => new Response(content.replace('01', '02')))
  await assert.rejects(downloads.part(manifest, 2), (error) => error instanceof ApiError && error.status === 400)
  await assert.rejects(downloads.part({ ...manifest, download_id: '../otro' }, 1), ApiError)
  assert.equal(calls.length, 0)
  await assert.rejects(downloads.part(manifest, 1), /integridad/)

  const aborted = AbortSignal.abort()
  await assert.rejects(downloads.part(manifest, 1, aborted), { name: 'AbortError' })
  assert.equal(calls.length, 1)
})

test('expired packages, authorization mismatches and responses for another package cannot confirm a download', async () => {
  const { downloads } = await setup((path) => {
    if (path === '/offline/downloads/') return ok({ ...manifest, ranch_id: deviceId }, 201)
    if (path === manifestPath) return ok({ ...manifest, download_id: deviceId })
    return Response.json({ success: false, error: { code: 'STATE_CONFLICT' } }, { status: 409 })
  })
  await assert.rejects(downloads.prepare(preparation), /no corresponde/)
  await assert.rejects(downloads.manifest(downloadId), /identificar/)
  await assert.rejects(downloads.confirm(downloadId, confirmationId),
    (error) => error instanceof ApiError && error.status === 409 && error.code === 'STATE_CONFLICT')
})
