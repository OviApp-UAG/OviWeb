import { useState } from 'react'
import { useResource } from '../../api/useResource'

type CatalogKind = 'BREED' | 'COLOR'
type AnimalCatalogItem = { kind: CatalogKind; code: string; version: string; label: string }

export function useAnimalCatalog(enabled: boolean) {
  const [revision, setRevision] = useState(0)
  const resource = useResource<AnimalCatalogItem[]>(enabled ? '/catalogs/' : undefined, revision)
  const labels = new Map<string, string>()
  const items = [...(resource.result?.data ?? [])].sort((a, b) =>
    a.version.localeCompare(b.version, 'es-MX', { numeric: true }))
  for (const item of items) labels.set(`${item.kind}:${item.code}`, item.label)

  return {
    ...resource,
    retry: () => setRevision((value) => value + 1),
    label(kind: CatalogKind, code?: string | null) {
      return code ? labels.get(`${kind}:${code}`) ?? 'Sin etiqueta disponible' : '—'
    },
  }
}
