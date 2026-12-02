import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Membership } from '../src/api/types.ts'
import { associationSelection } from '../src/features/association/activeAssociation.ts'

function membership(scope_type: Membership['scope_type'], scope_id: string, scope_name: string): Membership {
  return { id: scope_id, scope_type, scope_id, scope_name, profile: 'ASSOCIATION_ADMIN', permissions: [], principal: false }
}

const ranch = membership('RANCH', 'rancho', 'Rancho de prueba')
const first = membership('ASSOCIATION', 'a', 'Asociación A')
const second = membership('ASSOCIATION', 'b', 'Asociación B')

test('active association ignores ranch memberships and retains the selected scope across navigation', () => {
  assert.deepEqual(associationSelection([ranch, first, second], 'b'), {
    choices: [{ id: 'a', name: first.scope_name }, { id: 'b', name: second.scope_name }],
    active: { id: 'b', name: second.scope_name },
  })
})

test('active association falls back only to memberships still returned by the session', () => {
  assert.equal(associationSelection([ranch, second], 'a').active?.id, 'b')
  assert.deepEqual(associationSelection([ranch], 'a'), { choices: [], active: undefined })
})

test('a deep link opens only its own association when the account has that membership', () => {
  assert.equal(associationSelection([ranch, first, second], 'a', 'b').active?.id, 'b')
  assert.equal(associationSelection([ranch, first], 'a', 'b').active, undefined)
  assert.equal(associationSelection([ranch, first], 'a', ranch.scope_id).active, undefined)
})
