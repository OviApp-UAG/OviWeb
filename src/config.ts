export const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL || '/api').replace(/\/$/, '')
export const API_VERSION_URL = API_BASE_URL.endsWith('/v1') ? API_BASE_URL : `${API_BASE_URL}/v1`
export const CSRF_BOOTSTRAP_URL = import.meta.env?.VITE_CSRF_BOOTSTRAP_URL || '/api/csrf/'
