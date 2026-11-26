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
