import type { PendingRequest } from './types'

export function requestHref(id: string) {
  return `#solicitudes/${encodeURIComponent(id)}`
}

export function optionsFor(items: readonly PendingRequest[], select: (item: PendingRequest) => { id: string; name: string } | undefined) {
  const options = new Map<string, string>()
  for (const item of items) {
    const option = select(item)
    if (option) options.set(option.id, option.name)
  }
  return [...options].sort(([, first], [, second]) => first.localeCompare(second, 'es-MX'))
}
