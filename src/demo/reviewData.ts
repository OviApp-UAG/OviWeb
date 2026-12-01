import type { Membership } from '../api/types.ts'
import type { BirthSubmission, DuplicateReview } from '../pages/DuplicateReviews/duplicateData.ts'
import type { FrozenArchive } from '../pages/InstitutionalArchive/archive.ts'
import type { AffiliationRequest, RequestStatus } from '../pages/Requests/affiliationRequests.ts'
import type { CorrectionRequest } from '../pages/Requests/correctionRequests.ts'
import { associationId, secondaryAssociationId, ranchIds, userIds, json, page, fail } from './support.ts'

type Person = { id: string; nombre: string }
type Reviewer = Person & { memberships?: readonly Membership[] }
type AffiliationChange = { associationId: string; ranchId: string; action: 'AFFILIATED' | 'WITHDRAWN' }
type BirthResolution = {
  associationId: string
  ranchId: string
  motherFolio: string
  date: string
  kind: 'BIRTH' | 'CORRECTION'
  previousDate?: string
  offspring?: { folio: string | null; sex: string; breed: string | null; date: string }[]
}
type BirthReview = {
  id: string
  version: number
  ranch_id: string
  association_id: string
  ranch_name: string
  madre_folio: string
  created_at: string
  captura: BirthSubmission
}
type BirthCorrection = Extract<CorrectionRequest, { kind: 'BIRTH_CORRECTION' }>
type Consolidation = Extract<CorrectionRequest, { kind: 'ANIMAL_CONSOLIDATION' }> & { association_id: string }
type Affiliation = { id: string; nombre: string; scope: string }
type Evidence = { scope: string; permission: string; content: string }

function demoId(number: number) {
  return `cccccccc-cccc-4ccc-8ccc-${String(number).padStart(12, '0')}`
}

const receivedAt = '2026-11-18T15:20:00Z'
const reviewedAt = '2026-11-19T17:05:00Z'
const owner = { id: demoId(1), nombre: 'María Ríos' }
const secondOwner = { id: demoId(2), nombre: 'José Ramírez' }
const initialReviewer = { id: userIds[0], nombre: 'Ana Salgado' }
const ranches = {
  esperanza: { id: ranchIds[0], nombre: 'Rancho La Esperanza', scope: associationId },
  encino: { id: ranchIds[1], nombre: 'Rancho El Encino', scope: associationId },
  pinos: { id: ranchIds[2], nombre: 'Rancho Los Pinos', scope: associationId },
  mezquite: { id: ranchIds[3], nombre: 'Rancho El Mezquite', scope: secondaryAssociationId },
  lucia: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5', nombre: 'Rancho Santa Lucía', scope: associationId },
  canada: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6', nombre: 'Rancho La Cañada', scope: associationId },
} satisfies Record<string, Affiliation>
const sections = ['IDENTIFICATION', 'INVENTORY', 'BIRTHS', 'FILIATION', 'PROCEDURES']

function makeAffiliation(
  number: number, ranch: Affiliation, kind: AffiliationRequest['kind'], status: RequestStatus, person = owner,
): AffiliationRequest {
  const pending = status === 'PENDING'
  const pendingWithdrawal = pending && kind === 'WITHDRAWAL'
  return {
    id: demoId(number), version: pending ? 1 : 2, kind,
    ranch_id: ranch.id, ranch_name: ranch.nombre, association_id: ranch.scope, resource_id: demoId(number + 20),
    status, requested_at: pendingWithdrawal ? '2026-11-27T15:20:00Z' : receivedAt,
    withdrawal_due_at: pendingWithdrawal ? '2026-12-04T15:20:00Z' : null,
    requested_by: person, resolved_at: pending ? null : reviewedAt,
    resolved_by: pending ? null : initialReviewer,
    motivo: kind === 'WITHDRAWAL' ? 'El productor solicitó finalizar el vínculo institucional.' : 'El productor solicitó incorporarse a la asociación.',
    resolution_reason: pending ? null : status === 'APPROVED' ? 'Se revisó la documentación del trámite.' : 'La persona solicitante decidió cancelar el trámite.',
    proposed_changes: kind === 'AFFILIATION' ? [
      { field: 'shared_sections', value: sections }, { field: 'terms_version', value: '2026.1' },
    ] : [],
  }
}

function makeArchive(request: AffiliationRequest): FrozenArchive {
  const cutoff = request.resolved_at ?? reviewedAt
  const pinos = request.ranch_id === ranchIds[2]
  const municipality = pinos ? 'Jalostotitlán' : 'Tepatitlán de Morelos'
  const mother = pinos ? 'PIN-014' : 'PEL-0091'
  const offspring = pinos ? 'PIN-106' : 'PEL-0115'
  const breed = pinos ? 'Katahdin' : 'Pelibuey'
  const birth = pinos ? '2026-11-16' : '2026-02-15'
  return {
    id: request.resource_id, snapshot_at: cutoff, shared_sections: sections,
    affiliation: {
      id: request.resource_id, association_id: request.association_id, ranch_id: request.ranch_id,
      status: 'ENDED', active_from: pinos ? '2026-02-21T15:00:00Z' : '2026-02-03T15:00:00Z', ended_at: cutoff,
    },
    content: {
      association_id: request.association_id, ranch_id: request.ranch_id,
      sections: {
        IDENTIFICATION: { status: 'AVAILABLE', records: [{ nombre: request.ranch_name, estado: 'Jalisco', municipio: municipality }] },
        INVENTORY: { status: 'AVAILABLE', records: [
          { animal_id: demoId(70), folio: mother, sexo: 'FEMALE', raza_codigo: breed, fecha_nacimiento: pinos ? '2023-02-10' : '2025-08-17' },
          { animal_id: demoId(71), folio: offspring, sexo: 'MALE', raza_codigo: breed, fecha_nacimiento: birth },
        ] },
        BIRTHS: { status: 'AVAILABLE', records: [{ fecha_efectiva: birth, madre_id: demoId(70), nacidos_vivos: pinos ? 2 : 1, mortinatos: 0 }] },
        FILIATION: { status: 'AVAILABLE', records: [{ animal_id: demoId(71), progenitor_id: demoId(70), rol: 'MOTHER', certeza: 'DOCUMENTED' }] },
        PROCEDURES: { status: 'AVAILABLE', records: [{ kind: 'WITHDRAWAL', status: 'APPROVED', requested_at: request.requested_at, resolved_at: cutoff }] },
      },
      history: [{ action: 'RESOLVE', resource_type: 'AFILIACION', fecha_registro: cutoff, actor_type: 'USER',
        actor: request.resolved_by?.nombre ?? initialReviewer.nombre, motivo: request.resolution_reason }],
    },
  }
}

function makeCapture(folio: string, person: Person, date: string, breed = 'Pelibuey'): BirthSubmission {
  return {
    status: 'UNDER_REVIEW', actor_id: person.id, actor_name: person.nombre, responsible_name: person.nombre,
    fecha_efectiva: date, instante_efectivo: `${date}T14:15:00Z`, gestacion_id: null, responsable_id: person.id,
    evidence_ids: [], crias: [{ client_ref: folio, folio, sexo: 'FEMALE', condicion_nacimiento: 'LIVE',
      raza_codigo: breed, color_codigo: 'Café', peso_nacimiento_kg: 3.4 }],
  }
}

function makeBirth(number: number, ranch: Affiliation, folio: string, capture: BirthSubmission): BirthReview {
  return { id: demoId(number), version: 1, ranch_id: ranch.id, association_id: ranch.scope, ranch_name: ranch.nombre,
    madre_folio: folio, created_at: receivedAt, captura: capture }
}

function makeCorrection(number: number, ranch: Affiliation, folio: string, person: Person): BirthCorrection {
  return {
    id: demoId(number), version: 1, created_at: receivedAt, kind: 'BIRTH_CORRECTION', ranch_id: ranch.id,
    ranch_name: ranch.nombre, association_id: ranch.scope, resource_id: demoId(number + 50), resource_version: 1,
    current_resource_version: 1, madre_folio: folio, birth_date: '2026-11-16', status: 'PENDING',
    motivo: 'La fecha capturada se revisó contra la bitácora de campo y corresponde al día anterior.',
    proposed_changes: [{ field: 'fecha_efectiva', value: '2026-11-15' }], evidence_ids: [],
    sin_evidencia_motivo: 'La persona solicitante dejó la aclaración en la bitácora de campo.',
    requested_by: person, resolved_by: null, resolved_at: null, resolution_reason: null,
    attention_due_at: '2026-11-23T15:20:00Z', attention_overdue: true, reminder_due: true, escalation_due: false, previous_request_id: null,
  }
}

function makeConsolidation(): Consolidation {
  return {
    id: demoId(203), version: 1, created_at: receivedAt, kind: 'ANIMAL_CONSOLIDATION',
    ranch_id: ranches.esperanza.id, ranch_name: ranches.esperanza.nombre, association_id: ranches.esperanza.scope,
    resource_id: demoId(253), resource_version: 1, status: 'PENDING', motivo: 'Se identificaron dos fichas con el mismo arete.',
    evidence_ids: [], sin_evidencia_motivo: null, requester_id: owner.id, requested_by_name: owner.nombre,
    canonical_folio: 'ESP-014', duplicate_folio: 'ESP-014-B', resolution: null,
    proposed_changes: { canonical_animal_id: demoId(253), duplicate_animal_id: demoId(254), canonical_version: 1, duplicate_version: 1 },
  }
}

function makeDuplicate(number: number, ranch: Affiliation, folio: string): DuplicateReview {
  const prefix = folio.slice(0, 3)
  const breed = prefix === 'MEZ' ? 'Blackbelly' : 'Pelibuey'
  const gestation = demoId(number + 60)
  const first = makeCapture(`${prefix}-281`, owner, '2026-03-14', breed)
  const second = makeCapture(`${prefix}-282`, secondOwner, '2026-03-15', breed)
  return {
    id: demoId(number), version: 1, created_at: receivedAt, ranch_id: ranch.id, ranch_name: ranch.nombre,
    association_id: ranch.scope, madre_id: demoId(number + 50), madre_folio: folio, status: 'UNDER_REVIEW', coincidencia: 'PREGNANCY',
    captura: { ...second, gestacion_id: gestation, receipt: { received_at: receivedAt } },
    primer_envio: { ...first, gestacion_id: gestation, status: 'CONFIRMED', id: demoId(number + 51), tipo: 'BIRTH', version: 1,
      created_at: '2026-11-15T16:45:00Z' },
    resolucion: null,
  }
}

function matchesFilters(url: URL, row: { ranch_id: string; status?: string; kind?: string }) {
  const status = url.searchParams.get('status')
  const kind = url.searchParams.get('kind')
  const ranch = url.searchParams.get('ranch_id')
  return (!status || row.status === status) && (!kind || row.kind === kind) && (!ranch || row.ranch_id === ranch)
}

function reviewError(row: { version: number }, body: Record<string, unknown>, pending: boolean) {
  if (!pending || body.base_version !== row.version) return fail(409, 'Actualiza la consulta y vuelve a revisar el trámite.')
  const reasonLength = typeof body.motivo === 'string' ? [...body.motivo.trim()].length : 0
  if (reasonLength < 10 || reasonLength > 1000) return fail(400, 'Escribe un motivo de 10 a 1000 caracteres.')
}

export function createReviewData(
  onAffiliationChanged?: (change: AffiliationChange) => void,
  onBirthResolution?: (change: BirthResolution) => void,
) {
  const archived = makeAffiliation(14, ranches.canada, 'WITHDRAWAL', 'APPROVED')
  const affiliations: AffiliationRequest[] = [
    makeAffiliation(10, ranches.lucia, 'AFFILIATION', 'PENDING'),
    makeAffiliation(11, ranches.pinos, 'WITHDRAWAL', 'PENDING', secondOwner),
    makeAffiliation(12, ranches.esperanza, 'AFFILIATION', 'APPROVED'),
    makeAffiliation(13, ranches.encino, 'AFFILIATION', 'APPROVED', secondOwner),
    archived,
    makeAffiliation(15, ranches.mezquite, 'AFFILIATION', 'APPROVED', secondOwner),
  ]
  const archives = new Map([[archived.resource_id, makeArchive(archived)]])
  const births = [
    makeBirth(100, ranches.esperanza, 'ESP-014', makeCapture('ESP-321', owner, '2025-07-16')),
    makeBirth(101, ranches.encino, 'ENC-014', makeCapture('ENC-255', secondOwner, '2026-03-17', 'Dorper')),
    makeBirth(102, ranches.mezquite, 'MEZ-014', makeCapture('MEZ-124', secondOwner, '2025-07-17', 'Blackbelly')),
  ]
  const corrections: (BirthCorrection | Consolidation)[] = [
    makeCorrection(200, ranches.encino, 'ENC-014', owner),
    makeCorrection(201, ranches.esperanza, 'ESP-014', secondOwner),
    makeCorrection(202, ranches.mezquite, 'MEZ-014', secondOwner),
    makeConsolidation(),
  ]
  const duplicates = [makeDuplicate(300, ranches.esperanza, 'ESP-014'), makeDuplicate(301, ranches.mezquite, 'MEZ-014')]
  const evidence = new Map<string, Evidence>()

  function publishBirth(row: { association_id: string; ranch_id: string; madre_folio?: string | null }, capture: BirthSubmission) {
    const date = capture.fecha_efectiva
    if (!date || !row.madre_folio) return
    onBirthResolution?.({ kind: 'BIRTH', associationId: row.association_id, ranchId: row.ranch_id, motherFolio: row.madre_folio, date,
      offspring: capture.crias.filter((child) => child.condicion_nacimiento === 'LIVE').map((child) => ({
        folio: child.folio, sex: child.sexo, breed: child.raza_codigo, date,
      })) })
  }

  function attach(scope: string, permission: string, content: string) {
    const id = demoId(1000 + evidence.size)
    evidence.set(id, { scope, permission, content })
    return [id]
  }

  for (const row of affiliations) {
    const withdrawal = row.kind === 'WITHDRAWAL'
    row.evidence_ids = attach(row.association_id, 'affiliation.resolve', [
      withdrawal ? 'Solicitud de baja de afiliación' : 'Solicitud de incorporación',
      row.ranch_name, `Solicitante: ${row.requested_by?.nombre}`, `Fecha de recepción: ${row.requested_at.slice(0, 10)}`,
      withdrawal ? 'Se solicita el cierre del vínculo institucional del rancho.' :
        'El solicitante autoriza el uso de las secciones descritas en el expediente.',
    ].join('\n'))
  }
  for (const row of corrections) {
    row.evidence_ids = attach(row.association_id, 'correction.resolve', [
      `Bitácora de campo · ${row.ranch_name}`,
      ...(row.kind === 'BIRTH_CORRECTION' ? [`Folio de la madre: ${row.madre_folio}`,
        'El parto ocurrió el 15 de noviembre de 2026. La fecha se confirmó al cotejar el registro diario con la tarjeta del corral.'] :
        [`Registro principal: ${row.canonical_folio}`, `Registro duplicado: ${row.duplicate_folio}`,
          'Ambas fichas corresponden al mismo animal. Se conserva el registro principal y el historial de la corrección.']),
    ].join('\n'))
    row.sin_evidencia_motivo = null
  }
  for (const row of births) {
    row.captura.evidence_ids = attach(row.association_id, 'correction.resolve', [
      `Registro de parto · ${row.ranch_name}`, `Folio de la madre: ${row.madre_folio}`,
      `Fecha del parto: ${row.captura.fecha_efectiva}`, `Responsable: ${row.captura.actor_name}`,
      `Folio registrado de la cría: ${row.captura.crias[0].folio}`,
    ].join('\n'))
  }
  for (const row of duplicates) {
    for (const [title, entry] of [['Registrar parto', row.primer_envio], ['Captura para cotejo', row.captura]] as const) {
      entry.evidence_ids = attach(row.association_id, 'correction.resolve', [
        `${title} · ${row.ranch_name}`, `Folio de la madre: ${row.madre_folio}`,
        `Fecha del parto: ${entry.fecha_efectiva}`, `Folio de la cría: ${entry.crias[0].folio}`,
        `Responsable de captura: ${entry.actor_name}`,
      ].join('\n'))
    }
  }

  return (url: URL, method: string, body: Record<string, unknown>, reviewer: Reviewer = initialReviewer): Response | undefined => {
    const file = /^\/files\/([\w-]+)\/content\/$/.exec(url.pathname)
    if (file && method === 'GET') {
      const record = evidence.get(file[1])
      const allowed = record && reviewer.memberships?.some((membership) => membership.scope_type === 'ASSOCIATION' &&
        membership.scope_id === record.scope && membership.permissions.includes(record.permission))
      return allowed ? new Response(record.content, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }) :
        fail(404, 'El archivo no está disponible para tu cuenta.')
    }
    const parts = url.pathname.split('/').filter(Boolean)
    const index = parts.indexOf('associations')
    if (index < 0) return
    const [scope, collection, id, action, reviewId, reviewAction] = parts.slice(index + 1)
    if (method === 'GET' && collection === 'archives' && id && !action) {
      const archive = archives.get(id)
      return archive?.affiliation.association_id === scope ? json(archive) : fail(404, 'No se encontró el expediente histórico.')
    }
    if (method === 'GET' && !id) {
      if (collection === 'affiliation-requests') return page(affiliations.filter((row) => row.association_id === scope && matchesFilters(url, row)), url)
      if (collection === 'correction-requests') return page(corrections.filter((row) => row.association_id === scope && matchesFilters(url, row)), url)
      if (collection === 'birth-reviews') return page(births.filter((row) => row.association_id === scope && matchesFilters(url, row)), url)
      if (collection === 'duplicate-reviews') return page(duplicates.filter((row) => row.association_id === scope && matchesFilters(url, row)), url)
    }
    if (method !== 'POST') return
    const now = new Date().toISOString()
    if (collection === 'affiliation-requests' && (action === 'resolve' || action === 'confirm-withdrawal')) {
      const row = affiliations.find((item) => item.association_id === scope && item.id === id)
      if (!row) return fail(404, 'No se encontró la solicitud.')
      if (row.requested_by?.id === reviewer.id) return fail(403, 'La persona solicitante no puede resolver el trámite.')
      const error = reviewError(row, body, row.status === 'PENDING')
      if (error) return error
      const withdrawal = row.kind === 'WITHDRAWAL'
      const decision = withdrawal && action === 'confirm-withdrawal' ? 'APPROVE' : body.decision
      if ((withdrawal ? action !== 'confirm-withdrawal' : action !== 'resolve') || (decision !== 'APPROVE' && decision !== 'REJECT')) {
        return fail(400, 'La decisión no corresponde al trámite.')
      }
      row.status = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED'
      row.version += 1
      row.resolved_at = now
      row.resolved_by = reviewer
      row.resolution_reason = String(body.motivo).trim()
      if (decision === 'APPROVE') {
        if (withdrawal) archives.set(row.resource_id, makeArchive(row))
        onAffiliationChanged?.({ associationId: scope, ranchId: row.ranch_id, action: withdrawal ? 'WITHDRAWN' : 'AFFILIATED' })
      }
      return json({ request: row })
    }
    if (collection !== 'ranches' || reviewAction !== 'resolve') return
    if (action === 'birth-reviews') {
      const rowIndex = births.findIndex((item) => item.association_id === scope && item.ranch_id === id && item.id === reviewId)
      const row = births[rowIndex]
      if (!row) return fail(404, 'No se encontró la captura.')
      if (row.captura.actor_id === reviewer.id) return fail(403, 'La persona que hizo la captura no puede resolverla.')
      const error = reviewError(row, body, true)
      if (error) return error
      if (body.decision !== 'APPROVE' && body.decision !== 'REJECT') return fail(400, 'Selecciona una decisión válida.')
      births.splice(rowIndex, 1)
      if (body.decision === 'APPROVE') publishBirth(row, row.captura)
      return json({ ...row, version: row.version + 1, status: body.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED' })
    }
    if (action === 'correction-requests') {
      const row = corrections.find((item) => item.association_id === scope && item.ranch_id === id && item.id === reviewId)
      if (!row) return fail(404, 'No se encontró la corrección.')
      const requester = row.kind === 'BIRTH_CORRECTION' ? row.requested_by?.id : row.requester_id
      if (requester === reviewer.id) return fail(403, 'La persona solicitante no puede resolver la corrección.')
      const version = row.kind === 'BIRTH_CORRECTION' ? row.current_resource_version : row.resource_version
      const error = reviewError(row, body, row.status === 'PENDING' && body.resource_version === version)
      if (error) return error
      if (body.decision !== 'APPROVE' && body.decision !== 'REJECT') return fail(400, 'Selecciona una decisión válida.')
      row.status = body.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED'
      row.version += 1
      const reason = String(body.motivo).trim()
      if (row.kind === 'BIRTH_CORRECTION') {
        row.resolved_at = now
        row.resolved_by = reviewer
        row.resolution_reason = reason
        if (row.status === 'APPROVED') {
          row.current_resource_version++
          const date = row.proposed_changes.find(({ field }) => field === 'fecha_efectiva')?.value
          if (typeof date === 'string' && row.birth_date && row.madre_folio) {
            onBirthResolution?.({ kind: 'CORRECTION', associationId: row.association_id, ranchId: row.ranch_id,
              motherFolio: row.madre_folio, date, previousDate: row.birth_date })
          }
        }
      } else {
        row.resolved_by_name = reviewer.nombre
        row.resolution = { decision: row.status, motivo: reason, resolved_by: reviewer.id, resolved_at: now }
      }
      return json(row)
    }
    if (action === 'duplicate-reviews') {
      const row = duplicates.find((item) => item.association_id === scope && item.ranch_id === id && item.id === reviewId)
      if (!row) return fail(404, 'No se encontró la revisión.')
      if (row.captura.actor_id === reviewer.id) return fail(403, 'La persona que hizo la captura no puede resolverla.')
      const error = reviewError(row, body, row.status === 'UNDER_REVIEW' && body.first_resource_version === row.primer_envio.version)
      if (error) return error
      if (body.decision !== 'LINK_DUPLICATE' && body.decision !== 'ADMIT_DISTINCT') return fail(400, 'Selecciona una decisión válida.')
      row.status = body.decision === 'LINK_DUPLICATE' ? 'LINKED_DUPLICATE' : 'ADMITTED_DISTINCT'
      row.version += 1
      row.resolucion = { decision: body.decision, motivo: String(body.motivo).trim(), resolved_by: reviewer.id,
        resolved_by_name: reviewer.nombre, resolved_at: now, first_resource_version: row.primer_envio.version }
      if (body.decision === 'ADMIT_DISTINCT') publishBirth(row, row.captura)
      return json(row)
    }
  }
}
