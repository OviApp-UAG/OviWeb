import { associationId, secondaryAssociationId, ranchIds, fail, json, page } from './support.ts'

const seeds = [
  { id: ranchIds[0], association: associationId, name: 'Rancho La Esperanza', town: 'Tepatitlán de Morelos', initials: 'ESP', breed: 'Pelibuey', affiliationDate: '2026-01-15', status: 'ACTIVE' },
  { id: ranchIds[1], association: associationId, name: 'Rancho El Encino', town: 'Arandas', initials: 'ENC', breed: 'Dorper', affiliationDate: '2026-03-08', status: 'ACTIVE' },
  { id: ranchIds[2], association: associationId, name: 'Rancho Los Pinos', town: 'Jalostotitlán', initials: 'PIN', breed: 'Katahdin', affiliationDate: '2026-02-21', status: 'WITHDRAWAL_PENDING' },
  { id: ranchIds[3], association: secondaryAssociationId, name: 'Rancho El Mezquite', town: 'Lagos de Moreno', initials: 'MEZ', breed: 'Blackbelly', affiliationDate: '2026-04-20', status: 'ACTIVE' },
  { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5', association: associationId, name: 'Rancho Santa Lucía', town: 'San Miguel el Alto', initials: 'SLU', breed: 'Pelibuey', affiliationDate: '', status: 'PENDING' },
] as const
type RanchSeed = (typeof seeds)[number]
type AffiliationStatus = RanchSeed['status'] | 'ENDED'
type Movement = { date: string; title: string }
type RanchState = { status: AffiliationStatus; affiliationDate: string; history: Movement[]; production?: RanchProduction }
type AffiliationChange = { associationId: string; ranchId: string; action: 'AFFILIATED' | 'WITHDRAWN' }
type BirthChange = {
  associationId: string; ranchId: string; motherFolio: string; date: string; kind: 'BIRTH' | 'CORRECTION'
  previousDate?: string; offspring?: { folio: string | null; sex: string; breed: string | null; date: string }[]
}

function scopeState(ranch: RanchSeed): RanchState {
  const history: Movement[] = ranch.affiliationDate ? [{ date: ranch.affiliationDate, title: 'Afiliación aprobada' }] : []
  if (ranch.status === 'WITHDRAWAL_PENDING') history.push({ date: '2026-11-27', title: 'Solicitud de baja recibida' })
  return { status: ranch.status, affiliationDate: ranch.affiliationDate, history }
}

function directoryEntry(ranch: RanchSeed, status: AffiliationStatus) {
  return {
    id: ranch.id, version: 1, nombre: ranch.name, pais: 'México', estado: 'Jalisco', municipio: ranch.town,
    localidad: '', ubicacion_descriptiva: 'Zona rural de ' + ranch.town, timezone: 'America/Mexico_City',
    upp: 'UPP-' + ranch.initials + '-001', affiliation: { association_id: ranch.association, status },
  }
}

export type DemoAnimal = {
  folio: string; sexo: string; raza: string; nacimiento: string; etapa: string; estado: string;
  pesoAlNacer?: number; madre?: string; padre?: string
}

export type DemoRanchRecord = {
  affiliationDate: string; history: Movement[]; inventory: DemoAnimal[];
  births: { date: string; mother: string; offspring: string[]; state: string }[]
}
type RanchProduction = Pick<DemoRanchRecord, 'inventory' | 'births'>

function ranchRecord(ranch: RanchSeed, state: RanchState): DemoRanchRecord {
  const affiliation = { affiliationDate: state.affiliationDate, history: [...state.history].reverse() }
  if (state.production) return { ...affiliation, ...state.production }
  const mother = ranch.initials + '-014'
  const sire = ranch.initials + '-007'
  const first = ranch.initials + '-105'
  const second = ranch.initials + '-106'
  return {
    ...affiliation,
    inventory: [
      { folio: mother, sexo: 'Hembra', raza: ranch.breed, nacimiento: '2023-02-10', etapa: 'Vientre', estado: 'Activo', pesoAlNacer: 3.5 },
      { folio: sire, sexo: 'Macho', raza: ranch.breed, nacimiento: '2022-08-18', etapa: 'Semental', estado: 'Activo', pesoAlNacer: 4.1 },
      { folio: first, sexo: 'Hembra', raza: ranch.breed, nacimiento: '2026-11-16', etapa: 'Cría', estado: 'Activo', pesoAlNacer: 3.6, madre: mother, padre: sire },
      { folio: second, sexo: 'Macho', raza: ranch.breed, nacimiento: '2026-11-16', etapa: 'Cría', estado: 'Activo', pesoAlNacer: 3.8, madre: mother, padre: sire },
    ],
    births: [{ date: '2026-11-16', mother, offspring: [first, second], state: 'Confirmado' }],
  }
}

function auditEvents(ranch: RanchSeed) {
  return [
    { id: ranch.id + '-event-3', action: 'CORRECT', resource_type: 'MEDICION', actor_name: 'María Fernanda Ríos',
      actor_type: 'USER', fecha_registro: '2026-11-20T17:20:00Z', fecha_efectiva: '2026-11-16', motivo: 'Peso cotejado con la libreta de campo.',
      before_version: 1, after_version: 2, changes: [{ field: 'peso al nacer (kg)', before: 3.4, after: 3.6 }] },
    { id: ranch.id + '-event-2', action: 'CREATE', resource_type: 'PARTO', actor_name: 'Elena Morales',
      actor_type: 'USER', fecha_registro: '2026-11-16T20:30:00Z', fecha_efectiva: '2026-11-16', motivo: 'Registro de parto gemelar.',
      before_version: null, after_version: 1, changes: [{ field: 'folios de las crías', after: [ranch.initials + '-105', ranch.initials + '-106'] }] },
    { id: ranch.id + '-event-1', action: 'CREATE', resource_type: 'HEALTHAPPLICATION', actor_name: 'Iván Robles',
      actor_type: 'USER', fecha_registro: '2026-11-10T15:40:00Z', fecha_efectiva: '2026-11-10', motivo: 'Registro preventivo de sanidad.',
      before_version: null, after_version: 1, changes: [{ field: 'via', after: 'Subcutánea' }] },
  ]
}

function indicators(url: URL, record: DemoRanchRecord) {
  const shared = {
    definition_version: '1.0', calculation_version: 1, cohorte_id: null,
    fecha_corte: url.searchParams.get('fecha_corte') || '2026-12-01',
    fecha_desde: url.searchParams.get('fecha_desde'), fecha_hasta: url.searchParams.get('fecha_hasta'),
  }
  const count = record.inventory.filter(({ nacimiento }) => nacimiento <= shared.fecha_corte).length
  const births = record.births.filter(({ date }) => date <= shared.fecha_corte &&
    (!shared.fecha_desde || date >= shared.fecha_desde) && (!shared.fecha_hasta || date <= shared.fecha_hasta))
  const offspring = births.reduce((total, birth) => total + birth.offspring.length, 0)
  const records = [
    { ...shared, codigo: 'INVENTARIO_VIVO_CORTE', nombre: 'Animales vivos al corte', formula: 'Conteo de fichas activas',
      valor: count, unidad: 'animales', numerador: count, denominador: null, coverage: { observed: count, total: count }, quality: 'FINAL', explanation: null },
    { ...shared, codigo: 'PROLIFICIDAD', nombre: 'Prolificidad', formula: 'Crías nacidas ÷ partos confirmados',
      valor: births.length ? offspring / births.length : null, unidad: 'crías por parto', numerador: offspring,
      denominador: births.length, coverage: { observed: births.length, total: births.length },
      quality: births.length ? 'FINAL' : 'NOT_CALCULABLE', explanation: births.length ? null : 'No hay partos confirmados en el periodo.' },
    { ...shared, codigo: 'GANANCIA_DIARIA_PESO', nombre: 'Ganancia diaria de peso', formula: 'Diferencia de peso ÷ días entre mediciones',
      valor: null, unidad: 'kg/día', numerador: null, denominador: null, coverage: { observed: 0, total: 2 },
      quality: 'NOT_CALCULABLE', explanation: 'Para calcularla se requieren dos pesajes en fechas distintas.' },
  ]
  return json(url.searchParams.get('cohorte_id') ? [] : records)
}

function financialEntries(ranch: RanchSeed) {
  const base = { ranch_id: ranch.id, version: 1, adjusts_entry_id: null }
  return [
    { ...base, id: ranch.id + '-entry-3', fecha_hecho: '2026-11-26', tipo: 'INCOME', categoria_codigo: 'Venta de animales',
      descripcion: 'Venta de corderos', importe_mxn: '8400.00', paid_amount_mxn: '8400.00', outstanding_amount_mxn: '0.00',
      estado_pago: 'PAID', contraparte: 'Comercializadora Ovina del Valle', fecha_pago: '2026-11-26' },
    { ...base, id: ranch.id + '-entry-2', fecha_hecho: '2026-11-19', tipo: 'EXPENSE', categoria_codigo: 'Alimentación',
      descripcion: 'Compra de alimento', importe_mxn: '3200.00', paid_amount_mxn: '3200.00', outstanding_amount_mxn: '0.00',
      estado_pago: 'PAID', contraparte: 'Forrajes del Altiplano', fecha_pago: '2026-11-19' },
    { ...base, id: ranch.id + '-entry-1', fecha_hecho: '2026-11-17', tipo: 'EXPENSE', categoria_codigo: 'Sanidad',
      descripcion: 'Insumos veterinarios', importe_mxn: '980.00', paid_amount_mxn: '0.00', outstanding_amount_mxn: '980.00',
      estado_pago: 'PENDING', contraparte: 'Veterinaria Los Altos', fecha_pago: null },
  ]
}

function cashReport(url: URL, ranch: RanchSeed) {
  const from = url.searchParams.get('fecha_desde') || '2026-11-01'
  const to = url.searchParams.get('fecha_hasta') || '2026-11-30'
  const entries = financialEntries(ranch).filter(({ fecha_hecho }) => fecha_hecho >= from && fecha_hecho <= to)
  const sum = (type: string, field: 'paid_amount_mxn' | 'outstanding_amount_mxn') =>
    entries.filter(({ tipo }) => tipo === type).reduce((total, entry) => total + Number(entry[field]), 0)
  const paid = sum('EXPENSE', 'paid_amount_mxn')
  const received = sum('INCOME', 'paid_amount_mxn')
  return {
    fecha_desde: from, fecha_hasta: to, moneda: 'MXN', saldo_caja_mxn: (received - paid).toFixed(2),
    cobros_confirmados_mxn: received.toFixed(2), pagos_operativos_confirmados_mxn: paid.toFixed(2),
    pagos_inversion_confirmados_mxn: '0.00', pagos_confirmados_total_mxn: paid.toFixed(2),
    compromisos_por_cobrar_mxn: sum('INCOME', 'outstanding_amount_mxn').toFixed(2),
    compromisos_por_pagar_mxn: sum('EXPENSE', 'outstanding_amount_mxn').toFixed(2),
  }
}

type ExportSection = 'ANIMALS' | 'REPRODUCTION' | 'FINANCES'
type StoredExport = {
  manifest: {
    id: string; version: number; alcance: { tipo: string; ranch_id: string; association_id: string }
    fecha_corte: string; emitido_en: string; origen: string; schema_version: string; sections: ExportSection[]
    parts: { part_number: number; filename: string; bytes: number; sha256: string; content_type: string }[]
  }
  text: string
}

const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
const isVisible = (status: AffiliationStatus) => status === 'ACTIVE' || status === 'WITHDRAWAL_PENDING'
const ranchPath = /^\/associations\/([^/]+)\/ranches\/(?:([^/]+)\/(.+))?$/
const knownSections: Record<ExportSection, string[]> = {
  ANIMALS: ['animal.read'], REPRODUCTION: ['reproduction.read', 'birth.read'], FINANCES: ['finance.view'],
}
const isSection = (value: unknown): value is ExportSection => typeof value === 'string' && Object.hasOwn(knownSections, value)

export function createRanchData() {
  const states = new Map<string, RanchState>(seeds.map((ranch) => [ranch.id, scopeState(ranch)]))
  const exports = new Map<string, StoredExport>()

  async function prepareExport(url: URL, body: Record<string, unknown>, permissions?: ReadonlySet<string>) {
    const match = ranchPath.exec(url.pathname.replace(/^\/api\/v1(?=\/)/, ''))
    const [, scope, id, endpoint] = match ?? []
    const ranch = seeds.find(({ id: ranchId, association }) => ranchId === id && association === scope)
    const state = ranch && states.get(ranch.id)
    if (endpoint !== 'exports/' || !ranch || !state || !isVisible(state.status)) return fail(404, 'El rancho no está disponible para esta asociación.')
    const cut = typeof body.fecha_corte === 'string' ? body.fecha_corte : ''
    const parsed = new Date(cut)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cut) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== cut) {
      return fail(400, 'Selecciona una fecha de corte válida.')
    }
    if (!Array.isArray(body.sections) || !body.sections.length || !body.sections.every(isSection)) {
      return fail(400, 'Selecciona al menos una sección de la exportación.')
    }
    const sections = [...new Set<ExportSection>(body.sections)]
    if (permissions && (!permissions.has('export.read_allowed') || !sections.every((section) => knownSections[section].every((grant) => permissions.has(grant))))) {
      return fail(403, 'Tu perfil no tiene acceso a todas las secciones de la exportación.')
    }
    const record = ranchRecord(ranch, state)
    const issued = new Date().toISOString()
    const text = JSON.stringify({
      rancho: ranch.name, fecha_corte: cut, fecha_exportacion: issued,
      ...(sections.includes('ANIMALS') ? { animales: record.inventory.filter(({ nacimiento }) => nacimiento <= cut) } : {}),
      ...(sections.includes('REPRODUCTION') ? { nacimientos: record.births.filter(({ date }) => date <= cut) } : {}),
      ...(sections.includes('FINANCES') ? { asientos: financialEntries(ranch).filter(({ fecha_hecho }) => fecha_hecho <= cut) } : {}),
    }, null, 2)
    const bytes = new TextEncoder().encode(text)
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    if (!isVisible(state.status)) return fail(404, 'El rancho ya no está disponible para esta asociación.')
    const exportId = crypto.randomUUID()
    const manifest = {
      id: exportId, version: 1, alcance: { tipo: 'RANCH', ranch_id: ranch.id, association_id: ranch.association },
      fecha_corte: cut, emitido_en: issued, origen: 'Expediente institucional',
      schema_version: '1.0', sections, parts: [{
        part_number: 1, filename: 'expediente-' + ranch.initials.toLowerCase() + '-' + cut + '.json',
        bytes: bytes.byteLength, sha256: Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join(''),
        content_type: 'application/json',
      }],
    }
    exports.set(exportId, { manifest, text })
    return json(manifest, 201)
  }

  function exportResponse(url: URL, method: string, endpoint: string, ranch: RanchSeed, body: Record<string, unknown>) {
    const [, id, tail] = /^exports\/([^/]+)\/(.*)$/.exec(endpoint) ?? []
    const stored = exports.get(id)
    if (!stored || stored.manifest.alcance.ranch_id !== ranch.id || stored.manifest.alcance.association_id !== ranch.association) {
      return fail(404, 'La exportación no está disponible.')
    }
    if (!tail && method === 'GET') return json(stored.manifest)
    if (tail === 'download/' && method === 'POST' && body.part_number === 1) {
      const path = url.pathname.startsWith('/api/v1/') ? url.pathname : '/api/v1' + url.pathname
      return json({ part_number: 1, url: path + 'parte-1/' })
    }
    if (tail === 'download/parte-1/' && method === 'GET') {
      return new Response(stored.text, { headers: { 'Content-Type': stored.manifest.parts[0].content_type } })
    }
    return fail(404, 'El archivo solicitado no está disponible.')
  }

  function onAffiliationChanged({ associationId: scope, ranchId, action }: AffiliationChange) {
    const ranch = seeds.find(({ id, association }) => id === ranchId && association === scope)
    const state = ranch && states.get(ranch.id)
    if (!state) return
    const status = action === 'AFFILIATED' ? 'ACTIVE' : 'ENDED'
    if (state.status === status) return
    const date = new Date().toISOString().slice(0, 10)
    state.status = status
    if (status === 'ACTIVE') state.affiliationDate = date
    state.history.push({ date, title: status === 'ACTIVE' ? 'Afiliación aprobada' : 'Baja confirmada' })
  }

  function onBirthResolution({ associationId: scope, ranchId, kind, motherFolio, date, previousDate, offspring = [] }: BirthChange) {
    const ranch = seeds.find(({ id, association }) => id === ranchId && association === scope)
    const state = ranch && states.get(ranchId)
    if (!ranch || !state || !isVisible(state.status) || !motherFolio || !date) return
    const { inventory, births } = ranchRecord(ranch, state)
    const atNewDate = births.find((birth) => birth.mother === motherFolio && birth.date === date)

    if (kind === 'CORRECTION') {
      if (atNewDate) return
      const previous = births.find((birth) => birth.mother === motherFolio && birth.date === previousDate)
      state.production = previous ? {
        births: births.map((birth) => birth === previous ? { ...birth, date } : birth),
        inventory: inventory.map((animal) => animal.madre === motherFolio && animal.nacimiento === previousDate &&
          previous.offspring.includes(animal.folio) ? { ...animal, nacimiento: date } : animal),
      } : { births: [...births, { date, mother: motherFolio, offspring: [], state: 'Confirmado' }], inventory }
      return
    }

    const updatedInventory = [...inventory]
    const folios = new Set(atNewDate?.offspring)
    offspring.forEach((child, index) => {
      const folio = child.folio || `Sin folio (${motherFolio} · ${date} · ${index + 1})`
      folios.add(folio)
      if (updatedInventory.some((animal) => animal.folio === folio)) return
      updatedInventory.push({
        folio, sexo: child.sex === 'MALE' ? 'Macho' : child.sex === 'FEMALE' ? 'Hembra' : 'Por confirmar',
        raza: child.breed || 'Sin registro', nacimiento: child.date || date,
        etapa: 'Cría', estado: 'Activo', madre: motherFolio,
      })
    })
    const birth = { date, mother: motherFolio, offspring: [...folios], state: 'Confirmado' }
    state.production = {
      births: atNewDate ? births.map((item) => item === atNewDate ? birth : item) : [...births, birth],
      inventory: updatedInventory,
    }
  }

  function handle(url: URL, method: string, body: Record<string, unknown> = {}) {
    const path = url.pathname.replace(/^\/api\/v1(?=\/)/, '')
    const match = ranchPath.exec(path)
    if (!match) return undefined
    const [, scope, id, endpoint] = match
    if (!id && method === 'GET') {
      const name = normalize(url.searchParams.get('nombre') || '')
      const statusFilter = url.searchParams.get('affiliation_status')
      return page(seeds.flatMap((ranch) => {
        const state = states.get(ranch.id)
        return ranch.association === scope && state && isVisible(state.status) &&
          normalize(ranch.name).includes(name) && (!statusFilter || statusFilter === state.status)
          ? [directoryEntry(ranch, state.status)] : []
      }), url)
    }
    const readEndpoints = ['record/', 'audit-events/', 'indicators/', 'reports/cash/', 'financial-periods/']
    if (!endpoint || (!readEndpoints.includes(endpoint) && !endpoint.startsWith('financial-entries/') &&
      !endpoint.startsWith('exports/'))) return undefined
    const ranch = seeds.find((seed) => seed.id === id && seed.association === scope)
    const state = ranch && states.get(ranch.id)
    if (!ranch || !state || !isVisible(state.status)) return fail(404, 'El rancho no está disponible para esta asociación.')
    if (endpoint.startsWith('exports/')) return exportResponse(url, method, endpoint, ranch, body)
    if (method !== 'GET') return fail(405, 'El expediente institucional es de solo lectura.')
    if (endpoint === 'record/') return json(ranchRecord(ranch, state))
    if (endpoint === 'audit-events/') {
      const from = url.searchParams.get('fecha_desde')
      const to = url.searchParams.get('fecha_hasta')
      const type = url.searchParams.get('resource_type')
      return page(auditEvents(ranch).filter((event) => {
        const date = event.fecha_registro.slice(0, 10)
        return (!from || date >= from) && (!to || date <= to) && (!type || type === event.resource_type)
      }), url)
    }
    if (endpoint === 'indicators/') return indicators(url, ranchRecord(ranch, state))
    if (endpoint === 'reports/cash/') return json(cashReport(url, ranch))
    if (endpoint === 'financial-periods/') {
      const filter = url.searchParams.get('periodo')
      const totals = cashReport(new URL(url.origin), ranch)
      return page(!filter || filter === '2026-11' ? [{
        id: ranch.id + '-2026-11', periodo: '2026-11', status: 'OPEN',
        confirmed_income_mxn: totals.cobros_confirmados_mxn, confirmed_expense_mxn: totals.pagos_confirmados_total_mxn,
        pending_receivable_mxn: totals.compromisos_por_cobrar_mxn, pending_payable_mxn: totals.compromisos_por_pagar_mxn,
      }] : [], url)
    }
    const entries = financialEntries(ranch)
    if (endpoint === 'financial-entries/') {
      const type = url.searchParams.get('tipo')
      return page(entries.filter(({ tipo }) => !type || tipo === type), url)
    }
    const item = entries.find((entry) => endpoint === 'financial-entries/' + entry.id + '/')
    return item ? json(item) : fail(404, 'El asiento no está disponible.')
  }

  return Object.assign(handle, { onAffiliationChanged, onBirthResolution, prepareExport })
}
