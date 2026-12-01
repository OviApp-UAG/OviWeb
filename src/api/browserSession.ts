import { createDemoTransport } from '../demo/transport.ts'
import { SessionClient } from './session.ts'

const activityKey = 'oviweb.offline-demo.activity'
let pending = Promise.resolve()
let activity: { sessionId: string; at: number } | undefined
let storage: Storage | undefined
try { storage = window.sessionStorage } catch { /* This tab can still use local data in memory. */ }
try { activity = JSON.parse(storage?.getItem(activityKey) || 'null') ?? undefined } catch { /* Start without recorded activity. */ }
const deviceId = crypto.randomUUID()
const transport = createDemoTransport(storage)

export const apiSession = new SessionClient('/api/v1', {
  fetcher: transport,
  lock: (work) => {
    const result = pending.then(work)
    pending = result.then(() => undefined, () => undefined)
    return result
  },
  csrf: async () => 'oviweb-local',
  deviceId: () => deviceId,
  now: Date.now,
  readActivity: (sessionId) => activity?.sessionId === sessionId ? activity.at : undefined,
  writeActivity: (sessionId, at) => {
    activity = { sessionId, at }
    try { storage?.setItem(activityKey, JSON.stringify(activity)) } catch { /* Activity remains in memory. */ }
  },
  notify: () => {},
})

async function publicRequest<T>(path: string, data: object): Promise<T> {
  const response = await transport('/api/v1/auth/' + path + '/', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error?.message || 'No se pudo completar la solicitud.')
  return result.data as T
}

export const localAuth = {
  async register(input: { nombre: string; telefono: string; email: string; password: string }) {
    await publicRequest('register', input)
  },
  startRecovery(identifier: string) {
    return publicRequest<{ challenge_id: string; code: string }>('recovery/start', { identifier })
  },
  async finishRecovery(challengeId: string, code: string, password: string) {
    await publicRequest('recovery/finish', { challenge_id: challengeId, code, password })
  },
  completeSecondFactor: (code: string) => apiSession.completeSecondFactor(code),
  getChallengeCode: transport.getChallengeCode,
}
