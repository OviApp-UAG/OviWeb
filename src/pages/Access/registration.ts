import { API_VERSION_URL } from '../../config'
import { sameOriginUrl } from '../../api/sameOrigin'

export type RegistrationInput = {
  nombre: string
  telefono: string
  email: string
  password: string
  privacy_notice_version: string
  privacy_accepted: boolean
}

type RegistrationDetail = { field?: string; message?: string }
type RegistrationResponse = {
  success?: boolean
  data?: { id?: string }
  error?: { message?: string; details?: RegistrationDetail[] }
}

const fields: Record<string, string> = {
  nombre: 'Nombre',
  telefono: 'Teléfono',
  email: 'Correo electrónico',
  password: 'Contraseña',
  privacy_notice_version: 'Aviso de privacidad',
  privacy_accepted: 'Aviso de privacidad',
}

export async function registerAccount(input: RegistrationInput) {
  const endpoint = sameOriginUrl(`${API_VERSION_URL}/auth/register/`, window.location.origin)
  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      body: JSON.stringify(input),
    })
  } catch {
    throw new Error('No se pudo conectar con OviAPI. Verifica la conexión e inténtalo de nuevo.')
  }

  const result = await response.json().catch(() => undefined) as RegistrationResponse | undefined
  if (response.status === 201 && result?.success === true && typeof result.data?.id === 'string' && result.data.id) {
    return result.data.id
  }

  if (response.status === 429) throw new Error('Hubo demasiados intentos. Espera un momento antes de volver a intentar.')
  if (response.status === 503) throw new Error('OviAPI no puede registrar cuentas en este momento. Revisa que tenga configurado un aviso de privacidad vigente.')
  if (response.status >= 500) throw new Error('OviAPI tuvo un problema al registrar la cuenta. Inténtalo de nuevo más tarde.')
  const details = Array.isArray(result?.error?.details) ? result.error.details.flatMap((detail) => {
    if (typeof detail?.message !== 'string') return []
    const { field, message } = detail
    return [field && Object.hasOwn(fields, field) ? `${fields[field]}: ${message}` : message]
  }) : []
  throw new Error(details.join(' ') || result?.error?.message || 'OviAPI no pudo confirmar el registro.')
}
