import { useEffect, useSyncExternalStore } from 'react'
import { apiSession, restoreBrowserSession } from './browserSession'

export function useSession() {
  return useSyncExternalStore(apiSession.subscribe, apiSession.getSnapshot)
}

export function useSessionLifecycle() {
  useEffect(() => {
    void restoreBrowserSession()
    const activity = (event: Event) => { if (event.isTrusted) void apiSession.userActivity() }
    const check = () => apiSession.tick()
    document.addEventListener('pointerdown', activity, { passive: true })
    document.addEventListener('keydown', activity)
    document.addEventListener('visibilitychange', check)
    const timer = window.setInterval(check, 15_000)
    return () => {
      document.removeEventListener('pointerdown', activity)
      document.removeEventListener('keydown', activity)
      document.removeEventListener('visibilitychange', check)
      window.clearInterval(timer)
    }
  }, [])
}
