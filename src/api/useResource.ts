import { useEffect, useState } from 'react'
import { apiSession } from './browserSession'
import { useSession } from './useSession'
import type { ApiResult } from './types'

export function useResource<T>(path?: string, revision = 0) {
  const session = useSession()
  // Reauthentication must fetch again before showing data cached before a lock.
  const key = `${session.user?.id}:${session.generation}:${path}:${revision}:${session.phase}`
  const [state, setState] = useState<{ key: string; result?: ApiResult<T>; error?: string }>({ key: '' })
  const active = Boolean(path && (session.phase === 'authenticated' || session.phase === 'unverified'))
  useEffect(() => {
    if (!path || !active) return
    const controller = new AbortController()
    void apiSession.request<T>(path, { signal: controller.signal }).then(
      (result) => { if (!controller.signal.aborted) setState({ key, result }) },
      (error: unknown) => { if (!controller.signal.aborted) setState({ key, error: error instanceof Error ? error.message : 'No se pudo cargar la información.' }) },
    )
    return () => controller.abort()
  }, [path, key, active])
  if (state.key !== key) return { loading: active, result: undefined, error: undefined }
  const { result, error } = state
  return { result, error, loading: active && !result && !error }
}
