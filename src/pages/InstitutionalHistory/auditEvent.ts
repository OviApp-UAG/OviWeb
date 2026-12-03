export type AuditEvent = {
  id: string; action: string; resource_type: string; actor_name?: string; actor_type: string;
  fecha_registro: string; fecha_efectiva: string | null; motivo: string; before_version: number | null; after_version: number | null;
  changes: { field: string; before?: unknown; after?: unknown }[]
}

const actions: Record<string, string> = { CREATE: 'Alta', UPDATE: 'Actualización', CORRECT: 'Corrección', RESOLVE: 'Resolución', CANCEL: 'Cancelación', ANNUL: 'Anulación' }
export const auditResources: Record<string, string> = { ANIMAL: 'Animal', ANIMALFACT: 'Movimientos del animal', FOLIOESTANCIA: 'Folio',
  MEDICION: 'Medición', PARTO: 'Parto', CRIAPARTO: 'Cría', GESTACION: 'Gestación', REPRODUCTIVEASSESSMENT: 'Evaluación reproductiva',
  ESTANCIAANIMAL: 'Estancia', EVENTOREPRODUCTIVO: 'Evento reproductivo', PARENTAGE: 'Parentesco', HEALTHAPPLICATION: 'Tratamiento',
  WITHDRAWALALERT: 'Alerta de retiro', FINANCIALPERIOD: 'Periodo financiero', FINANCIALENTRY: 'Ingreso o gasto', FINANCIALPAYMENT: 'Pago',
  INGREDIENTVERSION: 'Ingrediente', NUTRITIONPROFILEVERSION: 'Perfil nutricional', FORMULAEVALUATION: 'Evaluación de fórmula', FORMULAVERSION: 'Fórmula' }

export function auditEventTitle({ action, resource_type }: AuditEvent) {
  return `${actions[action] ?? 'Movimiento'} · ${auditResources[resource_type.toUpperCase()] ?? 'Registro'}`
}
