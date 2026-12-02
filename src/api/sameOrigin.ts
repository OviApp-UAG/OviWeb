import { ApiError } from './session.ts'

export function sameOriginUrl(value: string, origin: string) {
  const url = URL.canParse(value, origin) ? new URL(value, origin) : undefined
  if (!url || url.origin !== origin || url.username || url.password) {
    throw new ApiError(0, 'El acceso necesita una conexión segura del portal con su API. Contacta al responsable del servicio.')
  }
  return url.href
}
