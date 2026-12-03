import { API_VERSION_URL, CSRF_BOOTSTRAP_URL } from '../config.ts'
import { ApiError, SessionClient } from './session.ts'
import { sameOriginUrl } from './sameOrigin.ts'

function consumeDemoLink() {
  const { hash, href } = window.location
  if (!hash.startsWith('#demo=')) return undefined
  const cleanUrl = new URL(href)
  cleanUrl.hash = ''
  try {
    window.history.replaceState(window.history.state, '', cleanUrl.href)
  } catch {
    window.location.replace(cleanUrl.href)
    return undefined
  }
  return hash.slice('#demo='.length)
}

// Scrub the fragment before React reads the navigation state.
let demoCode = consumeDemoLink()

const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('oviweb-session') : undefined
const sameOrigin = (value: string) => sameOriginUrl(value, window.location.origin)
function cookie(name: string) {
  try { return decodeURIComponent(document.cookie.split('; ').find((entry) => entry.startsWith(`${name}=`))?.slice(name.length + 1) || '') } catch { return '' }
}
async function csrf() {
  if (!cookie('csrftoken')) {
    const response = await fetch(sameOrigin(CSRF_BOOTSTRAP_URL), { credentials: 'same-origin', cache: 'no-store', redirect: 'error' })
    if (!response.ok) throw new ApiError(response.status, 'No fue posible preparar el inicio de sesión. Intenta nuevamente.')
  }
  const value = cookie('csrftoken')
  if (!value) throw new ApiError(0, 'No fue posible preparar el inicio de sesión. Verifica que las cookies estén habilitadas.')
  return value
}
function readActivity(sessionId: string) {
  try {
    const value = JSON.parse(localStorage.getItem('oviweb.activity') || 'null')
    return value?.sessionId === sessionId && typeof value.at === 'number' ? value.at : undefined
  } catch { return undefined }
}
// Only installation identity and activity metadata are persistent. All tokens stay in memory/HttpOnly cookies.
export const apiSession = new SessionClient(API_VERSION_URL, {
  fetcher: (input, init) => fetch(sameOrigin(String(input)), init),
  lock: (work) => {
    if (!navigator.locks) return Promise.reject(new ApiError(0, 'Usa un navegador actualizado para iniciar sesión de forma segura.'))
    return navigator.locks.request('oviweb-session-credentials', work)
  },
  csrf,
  now: () => Date.now(),
  deviceId: () => {
    try {
      const value = localStorage.getItem('oviweb.device-id')
      if (value && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) return value
      const id = crypto.randomUUID()
      localStorage.setItem('oviweb.device-id', id)
      return id
    } catch { return crypto.randomUUID() }
  },
  readActivity,
  writeActivity: (sessionId, at) => { try { localStorage.setItem('oviweb.activity', JSON.stringify({ sessionId, at })) } catch { /* A reload will require reauthentication. */ } },
  notify: (event) => channel?.postMessage(event),
})
channel?.addEventListener('message', (event: MessageEvent) => { if (event.data && typeof event.data.type === 'string') apiSession.receive(event.data) })

export function restoreBrowserSession() {
  const code = demoCode
  demoCode = undefined
  return apiSession.restore(code)
}
