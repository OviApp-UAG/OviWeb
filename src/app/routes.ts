export const accessRoutes = {
  '#acceso': 'login',
  '#acceso/registro': 'register',
  '#acceso/verificacion': 'verify',
  '#acceso/recuperacion': 'recover',
  '#acceso/recuperacion/confirmar': 'recoverConfirm',
  '#acceso/segundo-factor': 'mfa',
  '#acceso/confirmar-sesion': 'reauth',
} as const

export type AccessView = (typeof accessRoutes)[keyof typeof accessRoutes]

export const accountRoutes = {
  '#cuenta': { view: 'profile', label: 'Perfil' },
  '#cuenta/seguridad': { view: 'security', label: 'Seguridad' },
  '#cuenta/invitaciones': { view: 'invitations', label: 'Invitaciones recibidas' },
  '#cuenta/privacidad': { view: 'privacy', label: 'Privacidad' },
} as const

export type AccountView = (typeof accountRoutes)[keyof typeof accountRoutes]['view']

export const dataRoutes = {
  '#datos': { view: 'indicators', label: 'Indicadores' },
  '#datos/exportaciones': { view: 'exports', label: 'Exportaciones' },
  '#datos/sin-conexion': { view: 'offline', label: 'Consulta sin conexión' },
} as const

export type DataView = (typeof dataRoutes)[keyof typeof dataRoutes]['view']

export function institutionalHash(hash: string): string {
  const path = hash.split('?')[0]
  if (path === '#inicio' || path === '#mi-rancho') return '#resumen'
  if (path === '#datos/inventario') return '#ranchos-afiliados'
  if (['#ranchos-propios', '#afiliaciones/propias', '#solicitudes/sincronizacion', '#datos/nutricion', '#datos/importaciones'].includes(path)) {
    return '#seccion-no-disponible'
  }
  return path
}
