import type { Membership } from '../../api/types.ts'

export function associationSelection(memberships: readonly Membership[], selectedId: string | undefined, linkedId?: string) {
  const associations = new Map<string, string>()
  for (const membership of memberships) {
    if (membership.scope_type === 'ASSOCIATION') {
      associations.set(membership.scope_id, membership.scope_name)
    }
  }
  const choices = [...associations].map(([id, name]) => ({ id, name }))
  const active = linkedId === undefined ? choices.find(({ id }) => id === selectedId) ?? choices[0] :
    choices.find(({ id }) => id === linkedId)
  return { choices, active }
}
