import assert from 'node:assert/strict'
import { test } from 'node:test'
import { birthDifferences, duplicateResolutionPath, duplicateReviewsPath } from '../src/pages/DuplicateReviews/duplicateData.ts'
import type { BirthSubmission } from '../src/pages/DuplicateReviews/duplicateData.ts'
import { correctionResolution, reloadCorrection } from '../src/pages/Requests/correctionRequests.ts'
import type { CorrectionRequest } from '../src/pages/Requests/correctionRequests.ts'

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

test('reloading a correction rejects a matching ID outside the active association', async () => {
  const controller = new AbortController()
  const result = await reloadCorrection('asociacion', birthCorrection, async (path) => {
    assert.match(path, /^\/associations\/asociacion\/correction-requests\/\?/)
    return { data: [{ ...birthCorrection, association_id: 'ajena' }], meta: {} }
  }, controller.signal)
  assert.equal(result, undefined)
})
