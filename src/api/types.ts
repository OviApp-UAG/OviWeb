export type Membership = { id: string; scope_type: 'RANCH' | 'ASSOCIATION'; scope_id: string; scope_name: string; profile: string; permissions: string[]; principal: boolean }
export type OwnUser = { id: string; version: number; nombre: string; telefono: string | null; email: string; phone_verified: boolean; email_verified: boolean; contact_verification_required?: boolean; demo_email_verification_available?: boolean; demo_phone_verification_available?: boolean; memberships: Membership[] }
export type Pagination = { page: number; page_size: number; total_items: number; total_pages: number; has_next: boolean; has_previous: boolean }
export type OperationReceipt = {
  operation_id: string
  status: 'CONFIRMED' | 'EVIDENCE_PENDING' | 'UNDER_REVIEW' | 'CONFLICT' | 'REJECTED'
  received_at: string
  resource_id: string | null
  resource_version: number | null
}
export type ApiResult<T> = { data: T; meta: { pagination?: Pagination; request_id?: string; receipt?: OperationReceipt } }
export type SessionTokens = { access_token: string; expires_in: number; session_id: string; user: Pick<OwnUser, 'id' | 'nombre'> }
export type AuthChallenge = { challenge_id: string; status: 'PENDING' | 'MFA_REQUIRED'; expires_at: string }
export type MfaChallenge = AuthChallenge & { status: 'MFA_REQUIRED' }
export type Reauthentication = { authenticated_at: string; valid_until: string }
export type ContactKind = 'PHONE' | 'EMAIL'
export type RanchData = { id: string; version: number; nombre: string; municipio: string; estado: string; localidad: string; timezone: string; upp: string | null; affiliation: { status: string; association_id: string } | null }
export type AnimalData = { id: string; version: number; folio: string | null; sexo: string; raza_codigo: string; color_codigo: string; estado_registro: string; estado_inventario: string; fecha_nacimiento: string | null; edad: { meses: number | null; precision: string }; etapa: { etapa: string | null }; sanidad?: string; gestacion?: string; lactancia?: string }
export type InventoryData = { corte: string; vivos: number; animales: string[]; provisionales: string[]; muertos: string[]; salidos: string[]; extraviados: string[]; conciliacion: { inicio: number; entradas: number; muertes: number; salidas: number; extravios: number; final: number } }
export type GenealogyData = { aviso: string; nodos: { id: string; accesible: boolean; folio?: string | null }[]; vinculos: { hijo_id: string; rol: string; tipo: string; certeza: string; progenitor_id: string | null; motivo?: string; requiere_revision?: boolean; referencia_externa?: { nombre_o_identificador: string; emisor: string | null; folio: string | null } }[] }
export type InvitationData = { id: string; version: number; ranch_id: string; profile: string; permissions: string[]; status: string; created_at: string; expires_at: string; telefono?: string }
