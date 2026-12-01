import assert from 'node:assert/strict'
import { test } from 'node:test'
import { duplicateResolutionPath, duplicateReviewsPath } from '../src/pages/DuplicateReviews/duplicateData.ts'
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
