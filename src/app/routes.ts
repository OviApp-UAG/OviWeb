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
  '#datos/inventario': { view: 'inventory', label: 'Inventario por corte' },
  '#datos/exportaciones': { view: 'exports', label: 'Exportaciones' },
  '#datos/importaciones': { view: 'imports', label: 'Importaciones XLSX' },
  '#datos/nutricion': { view: 'nutrition', label: 'Nutrición' },
  '#datos/sin-conexion': { view: 'offline', label: 'Consulta sin conexión' },
} as const

export type DataView = (typeof dataRoutes)[keyof typeof dataRoutes]['view']
