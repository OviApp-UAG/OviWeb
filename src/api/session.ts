import type { ApiResult, AuthChallenge, ContactKind, MfaChallenge, OwnUser, Reauthentication, SessionTokens } from './types.ts'

export class ApiError extends Error {
  status: number
  code?: string
  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export type SessionState = {
  phase: 'loading' | 'guest' | 'authenticated' | 'unverified' | 'locked' | 'mfa'
  user?: OwnUser
  notice?: string
  generation?: number
  mfaChallenge?: MfaChallenge
}
type RequestOptions = { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown; signal?: AbortSignal }
export type SessionRuntime = {
  fetcher: typeof fetch
  lock: <T>(work: () => Promise<T>) => Promise<T>
  csrf: () => Promise<string>
  deviceId: () => string
  now: () => number
  readActivity: (sessionId: string) => number | undefined
  writeActivity: (sessionId: string, at: number) => void
  notify: (event: { type: 'login' | 'logout' | 'activity'; sessionId?: string; at?: number }) => void
}
const IDLE_MS = 30 * 60 * 1000

function needsContactVerification(user: OwnUser) {
  // Old API versions retain the strict behavior. Only the server can opt out.
  return user.contact_verification_required !== false && !user.phone_verified && !user.email_verified
}

function isChallenge(value: unknown, status: AuthChallenge['status']): value is AuthChallenge {
  return typeof value === 'object' && value !== null &&
    'challenge_id' in value && typeof value.challenge_id === 'string' &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value.challenge_id) &&
    'status' in value && value.status === status &&
    'expires_at' in value && typeof value.expires_at === 'string' && Number.isFinite(Date.parse(value.expires_at))
}

export class SessionClient {
  private state: SessionState = { phase: 'loading' }
  private listeners = new Set<() => void>()
  private accessToken?: string
  private expiresAt = 0
  private sessionId?: string
  private lastActivity = 0
  private activityAttempt = 0
  private epoch = 0
  private startup?: Promise<void>
  private refreshing?: Promise<void>
  private base: string
  private runtime: SessionRuntime
  constructor(base: string, runtime: SessionRuntime) { this.base = base; this.runtime = runtime }
  getSnapshot = () => this.state
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  private publish(next: SessionState) {
    this.state = { ...next, generation: this.epoch }
    this.listeners.forEach((listener) => listener())
  }
  private async sendResponse(path: string, options: RequestOptions = {}, token?: string, accept = 'application/json') {
    const method = options.method || 'GET'
    const headers = new Headers({ Accept: accept })
    if (token) headers.set('Authorization', `Bearer ${token}`)
    if (method !== 'GET') headers.set('X-CSRFToken', await this.runtime.csrf())
    const multipart = options.body instanceof FormData
    if (options.body !== undefined && !multipart) headers.set('Content-Type', 'application/json')
    try {
      return await this.runtime.fetcher(`${this.base}${path}`, {
        method, headers, credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: options.signal,
        body: multipart ? options.body as FormData : JSON.stringify(options.body),
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      throw new ApiError(0, 'No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.')
    }
  }
  private async send<T>(path: string, options: RequestOptions = {}, token?: string): Promise<ApiResult<T> & { status: number }> {
    const response = await this.sendResponse(path, options, token)
    if (response.status === 204) return { data: undefined as T, meta: {}, status: response.status }
    const result = await response.json().catch(() => null)
    if (!response.ok || result?.success !== true || !Object.hasOwn(result, 'data')) {
      const messages: Record<number, string> = {
        401: 'Tu sesión necesita confirmación. Vuelve a identificarte.',
        403: 'No tienes permiso para realizar esta acción.',
        404: 'La información no está disponible para tu cuenta.',
        409: 'La información cambió. Actualiza la consulta antes de continuar.',
        429: 'Hubo demasiados intentos. Espera antes de volver a intentar.',
      }
      throw new ApiError(response.status, messages[response.status] ||
        (response.status >= 500 ? 'El servicio no está disponible en este momento.' : result?.error?.message || 'No se pudo completar la solicitud.'), result?.error?.code)
    }
    return { data: result.data as T, meta: result.meta || {}, status: response.status }
  }
  private async sendSecurity<T>(path: string, body: unknown, expected: number, token?: string): Promise<T> {
    try {
      const result = await this.send<T>(path, { method: 'POST', body }, token)
      if (result.status !== expected) throw new ApiError(502, 'No se pudo confirmar la respuesta del servicio.')
      return result.data
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.status === 404 || error.status === 405) {
        throw new ApiError(error.status, 'Esta operación de seguridad no está disponible. Si necesitas ayuda, contacta al responsable del portal.')
      }
      if (error.status === 400) {
        throw new ApiError(400, 'Revisa los datos ingresados o solicita un código nuevo si el anterior venció.')
      }
      throw error
    }
  }
  private adopt(tokens: SessionTokens & { user: OwnUser }, interactive: boolean) {
    if (!tokens?.access_token || !tokens.session_id || !tokens.user?.id || !Number.isFinite(tokens.expires_in)) {
      throw new ApiError(502, 'No se pudo comprobar la sesión recibida.')
    }
    this.accessToken = tokens.access_token
    this.expiresAt = this.runtime.now() + tokens.expires_in * 1000
    this.sessionId = tokens.session_id
    if (interactive) this.runtime.writeActivity(tokens.session_id, this.runtime.now())
    this.lastActivity = interactive ? this.runtime.now() : this.runtime.readActivity(tokens.session_id) || 0
    const phase = this.runtime.now() - this.lastActivity >= IDLE_MS ? 'locked' :
      needsContactVerification(tokens.user) ? 'unverified' : 'authenticated'
    this.publish({ phase, user: tokens.user })
  }
  private lockSession(notice?: string) {
    this.epoch++
    this.publish({ phase: this.state.user ? 'locked' : 'guest', user: this.state.user, notice })
  }
  private clear(notice?: string) {
    this.epoch++
    this.accessToken = undefined
    this.sessionId = undefined
    this.publish({ phase: 'guest', notice })
  }
  private async finishLogin(tokens: SessionTokens, epoch: number) {
    if (!tokens?.access_token || epoch !== this.epoch) throw new ApiError(401, 'No se pudo confirmar el acceso.')
    const profile = await this.send<OwnUser>('/auth/me/', {}, tokens.access_token)
    if (epoch !== this.epoch) throw new ApiError(401, 'La sesión cambió. Vuelve a intentar.')
    this.adopt({ ...tokens, user: profile.data }, true)
    this.runtime.notify({ type: 'login', sessionId: this.sessionId })
  }
  private async adoptRefresh(tokens: SessionTokens, epoch: number) {
    const profile = await this.send<OwnUser>('/auth/me/', {}, tokens.access_token)
    if (epoch !== this.epoch) throw new ApiError(401, 'La sesión cambió. Vuelve a intentar.')
    this.adopt({ ...tokens, user: profile.data }, false)
  }
  private async refreshInside() {
    const epoch = this.epoch
    const response = await this.send<SessionTokens>('/auth/refresh/', { method: 'POST', body: {} })
    await this.adoptRefresh(response.data, epoch)
  }
  private refresh() {
    if (this.accessToken && this.expiresAt - this.runtime.now() > 30_000) return Promise.resolve()
    if (!this.refreshing) {
      const epoch = this.epoch
      this.refreshing = this.runtime.lock(async () => {
        // Recheck after waiting for another tab or request; never retry a consumed credential.
        if (this.accessToken && this.expiresAt - this.runtime.now() > 30_000) return
        await this.refreshInside()
      }).catch((error: unknown) => {
        if (epoch === this.epoch) this.lockSession('No se pudo confirmar la renovación. Vuelve a identificarte para continuar.')
        throw error
      }).finally(() => { this.refreshing = undefined })
    }
    return this.refreshing
  }
  restore(demoCode?: string) {
    if (!this.startup) {
      const epoch = this.epoch
      if (demoCode !== undefined) {
        this.startup = this.runtime.lock(async () => {
          if (epoch !== this.epoch || this.state.phase !== 'loading') return
          let existing: SessionTokens | undefined
          try {
            const response = await this.send<SessionTokens>('/auth/refresh/', { method: 'POST', body: {} })
            existing = response.data
          } catch (error) {
            if (!(error instanceof ApiError) || error.status !== 401) throw error
          }
          if (existing) {
            await this.adoptRefresh(existing, epoch)
            return
          }
          if (epoch !== this.epoch || this.state.phase !== 'loading') return
          if (!/^[A-Za-z0-9_-]{43}$/.test(demoCode)) throw new ApiError(400, 'El enlace de demostración no es válido.')
          const tokens = await this.sendSecurity<SessionTokens>('/auth/demo-access/', {
            code: demoCode, device_id: this.runtime.deviceId(),
          }, 200)
          await this.finishLogin(tokens, epoch)
        }).catch(() => {
          if (epoch === this.epoch && this.state.phase === 'loading') this.clear('No se pudo abrir la demostración. Usa un enlace vigente o inicia sesión.')
        })
      } else this.startup = this.refresh().catch((error: unknown) => {
        if (epoch === this.epoch || this.state.phase === 'guest') this.clear(error instanceof ApiError && error.status === 401 ? undefined : 'No se pudo comprobar una sesión anterior. Puedes intentar iniciar sesión.')
      })
    }
    return this.startup
  }
  async login(identifier: string, password: string) {
    const epoch = ++this.epoch
    await this.runtime.lock(async () => {
      if (epoch !== this.epoch) throw new ApiError(401, 'La sesión cambió. Vuelve a intentar.')
      const result = await this.send<SessionTokens | MfaChallenge>('/auth/login/', { method: 'POST', body: {
        identifier, password, client_type: 'WEB', device_id: this.runtime.deviceId(), device_name: 'Portal web',
      } })
      if (epoch !== this.epoch) throw new ApiError(401, 'La sesión cambió. Vuelve a intentar.')
      if (result.status === 202) {
        if (!isChallenge(result.data, 'MFA_REQUIRED') || result.data.status !== 'MFA_REQUIRED') {
          throw new ApiError(502, 'No se pudo comprobar el desafío de acceso.')
        }
        const { challenge_id, status, expires_at } = result.data
        this.accessToken = undefined
        this.sessionId = undefined
        this.publish({ phase: 'mfa', mfaChallenge: { challenge_id, status, expires_at } })
        return
      }
      if (result.status !== 200 || typeof result.data !== 'object' || !result.data || !('access_token' in result.data)) {
        throw new ApiError(502, 'No se pudo comprobar la sesión recibida.')
      }
      await this.finishLogin(result.data, epoch)
    })
  }
  async completeMfa(code: string) {
    const { phase, mfaChallenge } = this.state
    if (phase !== 'mfa' || !mfaChallenge) throw new ApiError(401, 'Inicia sesión para solicitar un código nuevo.')
    const epoch = this.epoch
    await this.runtime.lock(async () => {
      if (epoch !== this.epoch || this.state.phase !== 'mfa') throw new ApiError(401, 'Vuelve a iniciar sesión.')
      const tokens = await this.sendSecurity<SessionTokens>('/auth/mfa/verify/', {
        challenge_id: mfaChallenge.challenge_id, code,
      }, 200)
      await this.finishLogin(tokens, epoch)
    })
  }
  cancelMfa() {
    if (this.state.phase === 'mfa') this.clear()
  }
  async requestRecovery(identifier: string) {
    const data = await this.sendSecurity<unknown>('/auth/recovery-requests/', { identifier }, 202)
    // The response stays generic. Only the opaque challenge defined by DOC-002 can continue.
    return isChallenge(data, 'PENDING') ? data : undefined
  }
  async completeRecovery(challenge: AuthChallenge, code: string, newPassword: string, recoveryCode?: string) {
    const epoch = this.epoch
    await this.sendSecurity<unknown>(`/auth/recovery-requests/${encodeURIComponent(challenge.challenge_id)}/complete/`, {
      code, new_password: newPassword, recovery_code: recoveryCode,
    }, 200)
    if (epoch === this.epoch) this.clear('Se restableció tu contraseña. Vuelve a iniciar sesión.')
  }
  async requestContactChange(kind: ContactKind, newValue: string) {
    const data = await this.authenticated((token) => this.sendSecurity<unknown>('/auth/contact-changes/', {
      kind, new_value: newValue,
    }, 202, token))
    if (!isChallenge(data, 'PENDING')) throw new ApiError(502, 'No se pudo comprobar el desafío de verificación.')
    return data
  }
  async confirmContactChange(challenge: AuthChallenge, code: string) {
    await this.authenticated((token) => this.sendSecurity<unknown>(
      `/auth/verifications/${encodeURIComponent(challenge.challenge_id)}/confirm/`, { code }, 200, token,
    ))
  }
  async changePassword(currentPassword: string, newPassword: string) {
    await this.authenticated((token) => this.sendSecurity<unknown>('/auth/password-changes/', {
      current_password: currentPassword, new_password: newPassword,
    }, 200, token))
    this.clear('Contraseña actualizada. Inicia sesión de nuevo.')
    this.runtime.notify({ type: 'logout' })
  }
  async reauthenticate(password: string, totpCode?: string) {
    const epoch = this.epoch
    await this.runtime.lock(async () => {
      const { phase } = this.state
      if (epoch !== this.epoch || phase === 'guest' || phase === 'loading' || phase === 'mfa') {
        throw new ApiError(401, 'Inicia sesión para confirmar tu identidad.')
      }
      await this.sendSecurity<Reauthentication>('/auth/reauthenticate/', { password, totp_code: totpCode }, 200, this.accessToken)
      if (epoch !== this.epoch) throw new ApiError(401, 'La sesión cambió. Vuelve a intentar.')
      if (this.sessionId) this.runtime.writeActivity(this.sessionId, this.runtime.now())
      try { await this.refreshInside() } catch (error) { this.lockSession(); throw error }
      this.runtime.notify({ type: 'activity', sessionId: this.sessionId, at: this.lastActivity })
    })
  }
  async logout(all = false) {
    try {
      await this.runtime.lock(() => this.send(all ? '/auth/logout-all/' : '/auth/logout/', { method: 'POST', body: {} }, this.accessToken))
      this.clear()
      this.runtime.notify({ type: 'logout' })
    } catch (error) {
      this.lockSession('No se pudo confirmar el cierre. Intenta cerrar la sesión nuevamente.')
      throw error
    }
  }
  private async authenticated<T>(send: (token: string | undefined) => Promise<T>): Promise<T> {
    this.tick()
    if (this.state.phase !== 'authenticated' && this.state.phase !== 'unverified') throw new ApiError(401, 'Confirma tu sesión para continuar.')
    const epoch = this.epoch
    try {
      await this.refresh()
      if (epoch !== this.epoch) throw new ApiError(401, 'La sesión cambió.')
      if (this.getSnapshot().phase === 'locked') throw new ApiError(401, 'Confirma tu sesión para continuar.')
      const result = await send(this.accessToken)
      if (epoch !== this.epoch) throw new ApiError(401, 'La sesión cambió.')
      return result
    } catch (error) {
      if (epoch === this.epoch && error instanceof ApiError && error.status === 401) this.lockSession()
      throw error
    }
  }
  request<T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
    return this.authenticated(async (token) => {
      const { data, meta } = await this.send<T>(path, options, token)
      return { data, meta }
    })
  }
  requestBlob(path: string, options: Omit<RequestOptions, 'method'> & { method?: 'GET' | 'POST' } = {}): Promise<Blob> {
    if (!/^\/(?:[\w.:-]+\/)+$/.test(path) || path.split('/').some((segment) => segment === '.' || segment === '..')) {
      return Promise.reject(new ApiError(400, 'La ruta de descarga no es válida.'))
    }
    return this.authenticated(async (token) => {
      const response = await this.sendResponse(path, options, token, 'application/octet-stream,application/json;q=0.9')
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        throw new ApiError(response.status, result?.error?.message || 'No se pudo descargar el archivo.', result?.error?.code)
      }
      return response.blob()
    })
  }
  async reloadUser() {
    const result = await this.request<OwnUser>('/auth/me/')
    this.publish({ phase: needsContactVerification(result.data) ? 'unverified' : 'authenticated', user: result.data })
  }
  tick() {
    if ((this.state.phase === 'authenticated' || this.state.phase === 'unverified') && this.runtime.now() - this.lastActivity >= IDLE_MS) this.lockSession()
  }
  async userActivity() {
    this.tick()
    if (this.state.phase !== 'authenticated' || this.runtime.now() - this.activityAttempt < 60_000) return
    this.activityAttempt = this.runtime.now()
    try {
      await this.request('/auth/activity/', { method: 'POST', body: {} })
      if (this.sessionId && this.state.phase === 'authenticated') {
        this.lastActivity = this.runtime.now()
        this.runtime.writeActivity(this.sessionId, this.lastActivity)
        this.runtime.notify({ type: 'activity', sessionId: this.sessionId, at: this.lastActivity })
      }
    } catch { /* Keep the original inactivity deadline on errors; never simulate a successful heartbeat. */ }
  }
  receive(event: { type: string; sessionId?: string; at?: number }) {
    if (event.type === 'logout') this.clear('La sesión se cerró en otra pestaña.')
    if (event.type === 'login') {
      this.clear()
      this.publish({ phase: 'loading' })
      this.startup = undefined
      void this.restore()
    }
    if (event.type === 'activity' && event.sessionId === this.sessionId && typeof event.at === 'number') {
      this.lastActivity = this.runtime.readActivity(this.sessionId!) || this.lastActivity
    }
  }
}
