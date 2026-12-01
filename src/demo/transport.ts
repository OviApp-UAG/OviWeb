import { createLocalAuthData, type LocalStorageAccess } from './authData.ts'
import { createPeopleData } from './peopleData.ts'
import { createRanchData } from './ranchData.ts'
import { createReviewData } from './reviewData.ts'
import { demoSummary } from './summaryData.ts'
import { fail } from './support.ts'

export function createDemoTransport(storage?: LocalStorageAccess) {
  const auth = createLocalAuthData(storage)
  const ranches = createRanchData()
  const reviews = createReviewData(ranches.onAffiliationChanged, ranches.onBirthResolution)
  const people = createPeopleData()

  const respond: typeof fetch = async (input, init) => {
    const address = typeof input === 'string' || input instanceof URL ? input : input.url
    const request = input instanceof Request ? new Request(input, init) : new Request(new URL(address, 'https://oviweb.local'), init)
    request.signal.throwIfAborted()
    const url = new URL(request.url)
    if (url.origin !== 'https://oviweb.local' || !url.pathname.startsWith('/api/v1/')) {
      return fail(404, 'Esta dirección no está disponible en el portal.')
    }
    url.pathname = url.pathname.slice('/api/v1'.length)
    const method = request.method
    const path = url.pathname
    const payload: unknown = method === 'GET' ? undefined : await request.json().catch(() => undefined)
    const body = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload as Record<string, unknown> : {}
    request.signal.throwIfAborted()
    const token = request.headers.get('Authorization')
    if (path.startsWith('/auth/')) return auth.handle(path, method, body, token)
    const current = auth.user(token)
    if (!current) return fail(401, 'Inicia sesión.')
    const scope = /^\/associations\/([^/]+)\//.exec(path)?.[1]
    const membership = current.memberships.find(({ scope_type, scope_id }) => scope_type === 'ASSOCIATION' && scope_id === scope)
    if (scope && !membership) return fail(404, 'Esta asociación no está disponible para tu cuenta.')
    if (scope && method === 'GET' && path === '/associations/' + scope + '/demo-summary/') {
      return demoSummary(scope, current, (source) => reviews(source, 'GET', {}, current) ?? ranches(source, 'GET', {}))
    }
    if (membership && /^\/associations\/[^/]+\/ranches\/[^/]+\/exports\//.test(path)) {
      if (!membership.permissions.includes('export.read_allowed')) return fail(403, 'Tu perfil no permite consultar exportaciones.')
      if (method === 'POST' && path.endsWith('/exports/')) return ranches.prepareExport(url, body, new Set(membership.permissions))
    }

    return people(url, method, body, current) ?? reviews(url, method, body, current) ?? ranches(url, method, body) ??
      fail(404, 'No se encontraron datos para esta consulta.')
  }
  return Object.assign(respond, { getChallengeCode: auth.getChallengeCode })
}
