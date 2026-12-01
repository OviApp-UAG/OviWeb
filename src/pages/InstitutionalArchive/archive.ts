export function archiveHref(associationId: string, affiliationId: string) {
  return `#ranchos-afiliados/archivo/${encodeURIComponent(associationId)}/${encodeURIComponent(affiliationId)}`
}

export function archiveReference(value: string) {
  const reference = value.trim().toLowerCase()
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(reference) ? reference : undefined
}

export type ArchiveRecord = Record<string, unknown>

export type FrozenArchive = {
  id: string
  snapshot_at: string
  shared_sections: string[]
  affiliation: {
    id: string
    ranch_id: string
    association_id: string
    status: string
    active_from: string | null
    ended_at: string | null
  }
  content: {
    association_id?: string
    ranch_id?: string
    sections?: Record<string, { status: string; records: ArchiveRecord[] }>
    history?: ArchiveRecord[]
  }
}

export function matchesArchive(archive: FrozenArchive, associationId: string, affiliationId: string) {
  const affiliation = archive.affiliation
  return Boolean(affiliation && archive.content && affiliation.id === affiliationId && affiliation.association_id === associationId && affiliation.status === 'ENDED' &&
    (!archive.content.association_id || archive.content.association_id === associationId) &&
    (!archive.content.ranch_id || archive.content.ranch_id === affiliation.ranch_id))
}
