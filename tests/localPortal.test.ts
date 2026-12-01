import assert from 'node:assert/strict'
import test from 'node:test'
import { ApiError, SessionClient } from '../src/api/session.ts'
import { createDemoTransport } from '../src/demo/transport.ts'
import { associationId, secondaryAssociationId } from '../src/demo/support.ts'

function setup() {
  const transport = createDemoTransport()
  let activity: number | undefined
  const client = new SessionClient('/api/v1', {
    fetcher: transport, lock: (work) => work(), csrf: async () => 'local', deviceId: () => crypto.randomUUID(),
    now: Date.now, readActivity: () => activity, writeActivity: (_, at) => { activity = at }, notify: () => {},
  })
  async function publicRequest(path: string, body: object) {
    const response = await transport('/api/v1/auth/' + path + '/', { method: 'POST', body: JSON.stringify(body) })
    assert(response.ok, await response.clone().text())
    return (await response.json()).data
  }
  return { client, transport, publicRequest }
}

test('both accounts sign in locally using email and phone', async () => {
  const { client, transport } = setup()
  for (const [name, ...identifiers] of [
    ['Ana Salgado', 'prueba@prueba.com', '+520000000000'],
    ['Luis Herrera', 'demo@demo.com', '+523300000000'],
  ]) {
    for (const identifier of identifiers) {
      await client.login(identifier, 'prueba1!')
      assert.equal(client.getSnapshot().user?.nombre, name)
      const directory = await client.request<unknown[]>('/associations/' + associationId + '/ranches/')
      assert(directory.data.length > 0)
      await client.logout()
    }
  }
  await assert.rejects(client.login('prueba@prueba.com', 'incorrecta'))
  assert.equal((await transport('https://otro.example/api/v1/auth/me/')).status, 404)
})

test('accepting the institutional invitation opens the second association', async () => {
  const { client } = setup()
  await client.login('+523300000000', 'prueba1!')
  const path = '/associations/' + secondaryAssociationId + '/ranches/'
  await assert.rejects(client.request(path), (error: unknown) => error instanceof ApiError && error.status === 404)
  const list = await client.request<{ id: string; version: number; status: string; association_id: string }[]>('/invitations/')
  const invitation = list.data.find((item) => item.association_id === secondaryAssociationId && item.status === 'PENDING')
  assert(invitation)
  await client.request('/invitations/' + invitation.id + '/accept/', { method: 'POST',
    body: { base_version: invitation.version, operation_id: crypto.randomUUID() } })
  await client.reloadUser()
  assert(client.getSnapshot().user?.memberships.some(({ scope_id }) => scope_id === secondaryAssociationId))
  assert((await client.request<unknown[]>(path)).data.length > 0)
})

test('registration, verification, recovery and second factor complete in memory', async () => {
  const { client, transport, publicRequest } = setup()
  const identifier = 'cuenta@example.test'
  const phone = '+525500000001'
  await publicRequest('register', { nombre: 'Persona Contreras', email: identifier, telefono: phone, password: 'temporal123!' })
  await client.login(identifier, 'temporal123!')
  assert.equal(client.getSnapshot().phase, 'unverified')

  const verification = (await client.request<{ challenge_id: string; code: string }>('/auth/phone-verifications/',
    { method: 'POST', body: { telefono: phone } })).data
  await client.request('/auth/verifications/' + verification.challenge_id + '/confirm/', { method: 'POST', body: { code: verification.code } })
  await client.reloadUser()
  assert.equal(client.getSnapshot().phase, 'authenticated')
  await client.logout()

  const recovery = await publicRequest('recovery/start', { identifier })
  await publicRequest('recovery/finish', { ...recovery, password: 'renovada123!' })
  await client.login(phone, 'renovada123!')
  const factor = (await client.request<{ challenge_id: string; code: string }>('/auth/mfa/start/',
    { method: 'POST', body: { password: 'renovada123!' } })).data
  await client.request('/auth/mfa/confirm/', { method: 'POST', body: factor })
  await client.logout()

  await assert.rejects(client.login(identifier, 'renovada123!'), (error: unknown) =>
    error instanceof ApiError && error.code === 'SECOND_FACTOR_REQUIRED')
  const code = transport.getChallengeCode()
  assert(code)
  await client.completeSecondFactor(code)
  assert.equal(client.getSnapshot().user?.mfa_enabled, true)
})
