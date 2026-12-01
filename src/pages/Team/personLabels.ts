const profileNames: Record<string, string> = {
  OWNER: 'Propietario', WORKER: 'Trabajador', PRIVATE_VET: 'Veterinario particular',
  PRIVATE_VETERINARIAN: 'Veterinario particular', ASSOCIATION_VET: 'Veterinario institucional',
  ASSOCIATION_VETERINARIAN: 'Veterinario institucional', ASSOCIATION_ADMIN: 'Administrador de asociación',
  EVALUATOR: 'Técnico evaluador', EVALUATOR_TECH: 'Técnico evaluador',
}

const permissionNames: Record<string, string> = {
  'ranch.read': 'Consultar el rancho',
  'ranch.manage': 'Editar datos del rancho',
  'vinculo.read': 'Consultar al equipo',
  'vinculo.manage_workers': 'Gestionar trabajadores',
  'vinculo.manage_vets': 'Gestionar veterinarios',
  'vinculo.invite_co_owner': 'Invitar copropietarios',
  'vinculo.revoke_co_owner': 'Revocar acceso de copropietarios',
  'vinculo.manage_institutional_members': 'Gestionar el equipo de la asociación',
  'animal.read': 'Consultar animales',
  'animal.capture': 'Registrar animales',
  'animal.edit_direct': 'Editar datos de animales',
  'measurement.read': 'Consultar mediciones',
  'measurement.capture': 'Registrar mediciones',
  'birth.read': 'Consultar partos',
  'birth.capture': 'Registrar partos',
  'birth.attach_evidence': 'Adjuntar evidencia de partos',
  'health.read': 'Consultar el historial de salud',
  'health.capture': 'Registrar datos de salud',
  'health.validate_clinical': 'Validar diagnósticos y tratamientos',
  'isolation.read': 'Consultar aislamientos',
  'isolation.capture': 'Registrar aislamientos',
  'reproduction.read': 'Consultar el historial reproductivo',
  'reproduction.capture_event': 'Registrar eventos reproductivos',
  'reproduction.validate_aptitude': 'Validar aptitud reproductiva',
  'nutrition.read': 'Consultar planes de alimentación',
  'nutrition.manage_draft': 'Preparar planes de alimentación',
  'nutrition.validate': 'Validar planes de alimentación',
  'finance.read': 'Consultar registros financieros',
  'finance.view': 'Consultar información financiera detallada',
  'finance.capture': 'Registrar ingresos y gastos',
  'finance.authorize': 'Autorizar movimientos financieros',
  'finance.close': 'Cerrar periodos financieros',
  'mortality.capture': 'Registrar bajas de animales',
  'mortality.annul_direct': 'Anular bajas de animales',
  'movement.read': 'Consultar traslados de animales',
  'movement.draft': 'Preparar traslados de animales',
  'movement.confirm': 'Confirmar salidas de animales',
  'movement.accept': 'Aceptar llegadas de animales',
  'affiliation.request': 'Solicitar afiliación de ranchos',
  'affiliation.request_withdrawal': 'Solicitar baja de afiliación',
  'affiliation.resolve': 'Resolver solicitudes de afiliación',
  'affiliation.read_shared': 'Consultar expedientes compartidos',
  'affiliation.read_frozen_archive': 'Consultar expedientes históricos',
  'correction.request': 'Solicitar correcciones',
  'correction.resolve': 'Resolver solicitudes de corrección',
  'export.read_allowed': 'Consultar datos permitidos para exportación',
  'export.execute': 'Exportar registros',
  'data.import': 'Importar registros',
}

const statusNames: Record<string, string> = {
  ACTIVE: 'Activo', REVOKED: 'Revocado', SUSPENDED: 'Suspendido',
  NOT_STARTED: 'Programado', ENDED: 'Vencido',
  PENDING: 'Pendiente', ACCEPTED: 'Aceptada', REJECTED: 'Rechazada', CANCELLED: 'Cancelada', EXPIRED: 'Caducada',
}

export const profileName = (profile: string) => profileNames[profile] ?? 'Perfil sin descripción'
export const statusName = (status: string) => statusNames[status] ?? 'Estado sin descripción'
export const permissionName = (permission: string) => permissionNames[permission] ?? 'Permiso adicional'

export function memberStatus({ status, valid_from, valid_until }: { status: string; valid_from: string; valid_until: string | null }, now = Date.now()) {
  if (status !== 'ACTIVE') return status
  if (Date.parse(valid_from) > now) return 'NOT_STARTED'
  if (valid_until && Date.parse(valid_until) <= now) return 'ENDED'
  return status
}

export function memberName(nombre: string | null | undefined, previous = false) {
  return nombre?.trim() || (previous ? 'Integrante anterior' : 'Nombre no disponible')
}

export function invitationRecipient(hint?: string, authorizedPhone?: string) {
  if (hint) return hint.replaceAll('*', '•')
  return authorizedPhone ? `Teléfono terminado en ${authorizedPhone.slice(-2)}` : 'Teléfono reservado'
}
