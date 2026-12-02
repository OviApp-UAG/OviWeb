import assert from 'node:assert/strict'
import { test } from 'node:test'
import { birthDifferences, confirmsDuplicateResolution, duplicateResolutionPath, duplicateReviewsPath } from '../src/pages/DuplicateReviews/duplicateData.ts'
import type { BirthSubmission, DuplicateReview } from '../src/pages/DuplicateReviews/duplicateData.ts'
import { belongsToCorrectionInbox, birthTimeAuditPath, confirmsCorrection, correctionListPath, correctionResolution, reloadCorrection, reviewedBirthTime } from '../src/pages/Requests/correctionRequests.ts'
import type { CorrectionRequest } from '../src/pages/Requests/correctionRequests.ts'
import { confirmedAffiliationResolution, findRequest, requestDecision } from '../src/pages/Requests/affiliationRequests.ts'
import type { AffiliationRequest, AffiliationResolution } from '../src/pages/Requests/affiliationRequests.ts'
import type { ApiResult, OperationReceipt } from '../src/api/types.ts'

const birthCorrection: CorrectionRequest = {
  id: 'correccion', kind: 'BIRTH_CORRECTION', status: 'PENDING', ranch_id: 'rancho', association_id: 'asociacion',
  version: 1, resource_id: 'parto', resource_version: 2, current_resource_version: 3,
  motivo: 'Se corrigió la hora en el acta.', evidence_ids: [], sin_evidencia_motivo: null,
  proposed_changes: [{ field: 'hora_efectiva', value: '12:00:00Z' }], previous_request_id: null,
  created_at: '2026-11-30T00:00:00Z', requested_by: null, resolved_by: null, resolved_at: null, resolution_reason: null,
  attention_due_at: '2026-12-03T00:00:00Z', attention_overdue: false, reminder_due: false, escalation_due: false,
}

test('duplicate list and resolution use the active association in their paths', () => {
  assert.equal(duplicateReviewsPath('asociacion', 2, 'LINKED_DUPLICATE'),
    '/associations/asociacion/duplicate-reviews/?page=2&page_size=25&status=LINKED_DUPLICATE')
  assert.equal(duplicateResolutionPath('asociacion', 'rancho', 'revision'),
    '/associations/asociacion/ranches/rancho/duplicate-reviews/revision/resolve/')
})

test('duplicate comparison checks birth data independently of submission references and offspring order', () => {
  const birth: BirthSubmission = {
    status: 'CONFIRMED', actor_id: null, fecha_efectiva: '2026-11-30', instante_efectivo: '2026-11-30T18:00:00Z',
    gestacion_id: null, responsable_id: null, evidence_ids: [],
    crias: [
      { client_ref: 'original-1', folio: 'CRIA-1', sexo: 'MALE', condicion_nacimiento: 'LIVE', raza_codigo: null,
        color_codigo: null, peso_nacimiento_kg: '3.50' },
      { client_ref: 'original-2', folio: 'CRIA-2', sexo: 'FEMALE', condicion_nacimiento: 'LIVE', raza_codigo: null,
        color_codigo: null, peso_nacimiento_kg: 3.2 },
    ],
  }
  const sameBirth = { ...birth, instante_efectivo: '2026-11-30T12:00:00-06:00',
    crias: [birth.crias[1], { ...birth.crias[0], client_ref: 'new-1', folio: 'cria-1', peso_nacimiento_kg: 3.5 }] }
  assert.deepEqual(birthDifferences(birth, sameBirth), [])
  assert.deepEqual(birthDifferences(birth, { ...sameBirth, instante_efectivo: '2026-11-30T13:00:00-06:00',
    crias: [sameBirth.crias[0], { ...sameBirth.crias[1], peso_nacimiento_kg: 4 }] }), ['Hora del parto', 'Datos de las crías'])
})

test('a correction against an older birth version cannot be approved from the active association', () => {
  const resolution = correctionResolution('asociacion', birthCorrection)
  assert.equal(resolution.path, '/associations/asociacion/ranches/rancho/correction-requests/correccion/resolve/')
  assert.equal(resolution.resourceVersion, 3)
  assert.deepEqual(resolution.decisions.map(({ value }) => value), ['REJECT'])
})

test('a birth time is comparable only from the audit event for the exact current resource and ranch', () => {
  const event = { resource_type: 'Parto', resource_id: birthCorrection.resource_id, scope: 'ranch:rancho',
    after_version: 3, changes: [{ field: 'effective_time', after: '2026-12-02T11:00:00-06:00' }] }
  assert.equal(birthTimeAuditPath(birthCorrection), '/associations/asociacion/ranches/rancho/audit-events/?resource_type=PARTO&resource_id=parto&page_size=25')
  assert.equal(reviewedBirthTime([event], birthCorrection), '11:00:00-06:00')
  assert.equal(reviewedBirthTime([
    { ...event, after_version: 2 }, { ...event, scope: 'ranch:externo' }, { ...event, resource_id: 'otro' },
    { ...event, changes: [{ field: 'effective_time', after: '2026-12-02' }] },
  ], birthCorrection), undefined)
})

test('reloading a correction rejects a matching ID outside the active association', async () => {
  const controller = new AbortController()
  const result = await reloadCorrection('asociacion', birthCorrection, async (path) => {
    assert.match(path, /^\/associations\/asociacion\/correction-requests\/\?/)
    return { data: [{ ...birthCorrection, association_id: 'ajena' }], meta: {} }
  }, controller.signal)
  assert.equal(result, undefined)
})

test('institutional death requests use their own filter, scope and review version', () => {
  const request: CorrectionRequest = {
    ...birthCorrection, kind: 'DEATH_CORRECTION', animal_id: 'animal', requested_at: birthCorrection.created_at,
    proposed_changes: { causa: 'Causa corregida en el acta' },
  }
  assert.equal(belongsToCorrectionInbox(request, 'asociacion'), true)
  assert.equal(belongsToCorrectionInbox(request, 'ajena'), false)
  assert.match(correctionListPath('asociacion', { page: 1, kind: request.kind }), /kind=DEATH_CORRECTION$/)
  assert.equal(correctionResolution('asociacion', request).resourceVersion, request.current_resource_version)
})

function receipt(resourceId: string, version: number): OperationReceipt {
  return { operation_id: 'operacion', status: 'CONFIRMED', received_at: '2026-12-02T18:00:00Z', resource_id: resourceId, resource_version: version }
}

test('a correction uses its scoped result and operation receipt before confirming', () => {
  const corrected = { ...birthCorrection, status: 'REJECTED', version: 2 }
  const meta = { receipt: receipt(birthCorrection.id, 2) }
  const result = { data: { request: corrected, resource: null }, meta }

  assert.equal(confirmsCorrection(result, birthCorrection, 'operacion', 'REJECT'), true)
  assert.equal(confirmsCorrection(result, birthCorrection, 'otra', 'REJECT'), false)
  assert.equal(confirmsCorrection(result, birthCorrection, 'operacion', 'APPROVE'), false)
  assert.equal(confirmsCorrection({ ...result, meta: {} }, birthCorrection, 'operacion', 'REJECT'), false)
  assert.equal(confirmsCorrection({ data: { request: { ...corrected, association_id: 'ajena' }, resource: null }, meta },
    birthCorrection, 'operacion', 'REJECT'), false)
})

test('affiliation commands verify the reviewed version and the confirmed request even after a later withdrawal', async () => {
  const timestamp = '2026-11-30T20:00:00Z'
  const pending: AffiliationRequest = {
    id: '5e34a626-30d2-40d2-996e-e2386ded2591', version: 1, created_at: timestamp, updated_at: timestamp, kind: 'WITHDRAWAL',
    ranch_id: 'rancho', ranch_name: 'Rancho de prueba', association_id: 'asociacion', resource_id: 'afiliacion', resource_version: 3,
    evidence_ids: [], status: 'PENDING', requested_at: timestamp, requested_by: null, resolved_at: null, resolved_by: null,
    motivo: 'Se solicita la baja.', proposed_changes: [{ field: 'status', value: 'ENDED' }], resolution_reason: null, decision: null,
  }
  const reason = 'Se confirma con el expediente revisado.'
  assert.deepEqual(requestDecision(pending.association_id, pending, 'APPROVE', reason, 'operacion'), {
    path: `/associations/asociacion/affiliation-requests/${pending.id}/confirm-withdrawal/`,
    body: { operation_id: 'operacion', base_version: 1, motivo: reason },
  })
  const result: ApiResult<AffiliationResolution> = {
    data: {
      request: { ...pending, status: 'APPROVED', decision: 'APPROVE', resolved_at: timestamp, resolution_reason: reason, version: 2 },
      resource: {
        id: pending.resource_id, version: 4, created_at: timestamp, updated_at: timestamp, ranch_id: pending.ranch_id,
        association_id: pending.association_id, status: 'ENDED', shared_sections: ['IDENTIFICATION'], terms_version: '1.0',
        requested_by: null, requested_at: timestamp, active_from: timestamp, withdrawal_requested_at: timestamp,
        withdrawal_due_at: '2026-12-07T06:00:00Z', ended_at: timestamp,
      },
    },
    meta: { receipt: receipt(pending.id, 2) },
  }
  assert.equal(confirmedAffiliationResolution(result, pending, 'APPROVE', 'operacion'), result.data.request)
  assert.equal(confirmedAffiliationResolution({ ...result, meta: {} }, pending, 'APPROVE', 'operacion'), undefined)
  assert.equal(confirmedAffiliationResolution({
    ...result, data: { ...result.data, resource: { ...result.data.resource, association_id: 'ajena' } },
  }, pending, 'APPROVE', 'operacion'), undefined)

  const application = { ...pending, kind: 'AFFILIATION' as const }
  assert.deepEqual(requestDecision(application.association_id, application, 'APPROVE', reason, 'operacion'), {
    path: `/associations/asociacion/affiliation-requests/${application.id}/resolve/`,
    body: { operation_id: 'operacion', base_version: 1, motivo: reason, decision: 'APPROVE' },
  })
  const replayed = { ...result, data: { ...result.data, request: { ...result.data.request, kind: application.kind } } }
  assert.equal(confirmedAffiliationResolution(replayed, application, 'APPROVE', 'operacion'), replayed.data.request)

  const paths: string[] = []
  const found = await findRequest(application.association_id, application.id, async (path) => {
    paths.push(path)
    const first = paths.length === 1
    return {
      data: [first ? { ...application, association_id: 'ajena' } : application],
      meta: { pagination: { page: first ? 1 : 2, page_size: 100, total_items: 2, total_pages: 2, has_next: first, has_previous: !first } },
    }
  }, new AbortController().signal)
  assert.equal(found, application)
  assert.deepEqual(paths, [1, 2].map((page) => `/associations/asociacion/affiliation-requests/?page=${page}&page_size=100`))
})

test('duplicate resolution rejects a stale version or a decision that differs from the submission', () => {
  const timestamp = '2026-11-30T00:00:00Z'
  const capture: BirthSubmission = {
    status: 'UNDER_REVIEW', actor_id: null, fecha_efectiva: '2026-11-30', instante_efectivo: timestamp,
    gestacion_id: null, responsable_id: null, evidence_ids: [], crias: [],
  }
  const review: DuplicateReview = {
    id: 'revision', version: 1, created_at: timestamp, ranch_id: 'rancho', association_id: 'asociacion', ranch_name: 'Rancho de prueba',
    madre_id: 'animal', status: 'UNDER_REVIEW', coincidencia: 'MOTHER_DATE', resolucion: null,
    captura: { ...capture, receipt: { received_at: timestamp } },
    primer_envio: { ...capture, id: 'parto', tipo: 'BIRTH', version: 3, created_at: timestamp },
  }
  const result = {
    id: review.id, ranch_id: review.ranch_id, version: 2, status: 'LINKED_DUPLICATE',
    resolucion: { decision: 'LINK_DUPLICATE', first_resource_version: 3 },
  }
  assert.equal(confirmsDuplicateResolution(result, review, 'LINK_DUPLICATE'), true)
  assert.equal(confirmsDuplicateResolution(result, review, 'ADMIT_DISTINCT'), false)
  assert.equal(confirmsDuplicateResolution({ ...result, version: 1 }, review, 'LINK_DUPLICATE'), false)
})
