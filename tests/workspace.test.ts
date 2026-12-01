import assert from 'node:assert/strict'
import test from 'node:test'
import { portalWorkspace, reportEntry } from '../src/app/workspace.ts'
import type { Membership } from '../src/api/types.ts'

test('the default workspace follows memberships and producer routes override the last selection', () => {
  assert.equal(portalWorkspace('#inicio', undefined, true, true), 'producer')
  assert.equal(portalWorkspace('#inicio', undefined, false, true), 'association')
  assert.equal(portalWorkspace('#datos/inventario?rancho=rancho-activo', 'association', true, true), 'producer')
})

test('saved report links recover their workspace regardless of the last visited area', () => {
  const owner: Membership = {
    id: 'member', scope_type: 'RANCH', scope_id: 'ranch', scope_name: 'Mi rancho',
    profile: 'OWNER', permissions: ['finance.close'], principal: true,
  }
  const association: Membership = {
    ...owner, id: 'institutional-member', scope_type: 'ASSOCIATION', scope_id: 'association',
    scope_name: 'Asociación', profile: 'ASSOCIATION_ADMIN', permissions: ['affiliation.read_shared', 'export.read_allowed'],
  }
  assert.equal(reportEntry('producer', [owner]), '#datos?espacio=rancho')
  assert.equal(reportEntry('association', [association]), '#datos/exportaciones?espacio=asociacion')
  assert.equal(portalWorkspace('#datos/exportaciones?espacio=asociacion', 'producer', true, true), 'association')
  assert.equal(portalWorkspace('#datos?espacio=rancho', 'association', true, true), 'producer')
})
