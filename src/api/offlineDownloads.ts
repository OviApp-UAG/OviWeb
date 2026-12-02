import { ApiError, type SessionClient } from './session.ts'

export type OfflineAuthorizationRequest = {
  device_id: string
  ranch_ids: readonly string[]
  sections: readonly string[]
}

export type OfflineAuthorization = {
  id: string
  account_id: string
  device_id: string
  scopes: string[]
  effective_permissions: Record<string, string[]>
  server_reference_at: string
  issued_at: string
  expires_at: string
}

type OfflineSelection = {
  sections: readonly string[]
  animal_ids?: readonly string[]
  lote_ids?: readonly string[]
  include_photos: boolean
}

export type PrepareOfflineDownload = OfflineSelection & {
  operation_id: string
  authorization_id: string
  device_id: string
  ranch_id: string
}

type OfflinePart = {
  part_number: number
  record_count: number
  size_bytes: number
  sha256: string
}

export type OfflineManifest = {
  download_id: string
  schema_version: string
  ranch_id: string
  as_of: string
  authorization_id: string
  offline_expires_at: string
  selection: OfflineSelection
  // DOC-002 describes the contents without fixing these nested JSON shapes.
  coverage: unknown
  counts: unknown
  size_bytes: number
  parts: OfflinePart[]
  files: { file_id: string; version: number; size_bytes: number; sha256: string }[]
}

const uuid4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const sha256Hex = /^[0-9a-f]{64}$/
const downloads = '/offline/downloads/'

function downloadPath(downloadId: string) {
  if (!uuid4.test(downloadId)) throw new ApiError(400, 'La referencia de la copia no es válida.')
  return `${downloads}${downloadId.toLowerCase()}/`
}

function requireManifestIdentity(manifest: OfflineManifest, downloadId?: string) {
  if (typeof manifest?.download_id !== 'string' || !uuid4.test(manifest.download_id) ||
      (downloadId && manifest.download_id !== downloadId.toLowerCase())) {
    throw new ApiError(502, 'No se pudo identificar la copia recibida.')
  }
}

// DOC-002 §1.6.13 and ADR-007. Use only when the server binds downloads to the intended scope.
export function offlineDownloads(client: Pick<SessionClient, 'request' | 'requestBlob'>) {
  return {
    authorize({ device_id, ranch_ids, sections }: OfflineAuthorizationRequest, signal?: AbortSignal) {
      return client.request<OfflineAuthorization>('/sync/authorization/', {
        method: 'POST', body: { device_id, ranch_ids, sections }, signal,
      })
    },
    async prepare(input: PrepareOfflineDownload, signal?: AbortSignal) {
      const { operation_id, authorization_id, device_id, ranch_id, sections, animal_ids, lote_ids, include_photos } = input
      const result = await client.request<OfflineManifest>(downloads, {
        method: 'POST', body: { operation_id, authorization_id, device_id, ranch_id, sections, animal_ids, lote_ids, include_photos }, signal,
      })
      requireManifestIdentity(result.data)
      if (result.data.ranch_id !== ranch_id.toLowerCase() || result.data.authorization_id !== authorization_id.toLowerCase()) {
        throw new ApiError(502, 'La copia recibida no corresponde al rancho y la autorización solicitados.')
      }
      return result
    },
    async manifest(downloadId: string, signal?: AbortSignal) {
      const result = await client.request<OfflineManifest>(downloadPath(downloadId), { signal })
      requireManifestIdentity(result.data, downloadId)
      return result
    },
    async part(manifest: Pick<OfflineManifest, 'download_id' | 'parts'>, partNumber: number, signal?: AbortSignal) {
      const path = downloadPath(manifest.download_id)
      const parts = Array.isArray(manifest.parts) ? manifest.parts.filter((item) => item?.part_number === partNumber) : []
      const part = parts[0]
      if (!Number.isSafeInteger(partNumber) || partNumber < 1 || parts.length !== 1 ||
          !Number.isSafeInteger(part.record_count) || part.record_count < 0 || part.record_count > 100 ||
          !Number.isSafeInteger(part.size_bytes) || part.size_bytes < 1 || !sha256Hex.test(part.sha256)) {
        throw new ApiError(400, 'La parte solicitada no tiene una referencia válida en la copia.')
      }
      signal?.throwIfAborted()
      const blob = await client.requestBlob(`${path}parts/${partNumber}/`, { signal })
      if (blob.size !== part.size_bytes) throw new ApiError(502, 'La parte descargada tiene un tamaño incorrecto.')
      const bytes = await blob.arrayBuffer()
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
      const hex = Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')
      signal?.throwIfAborted()
      if (hex !== part.sha256) throw new ApiError(502, 'No se pudo comprobar la integridad de la parte descargada.')
      try {
        const json: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
        return { blob, json }
      } catch {
        throw new ApiError(502, 'La parte descargada no contiene un archivo JSON válido.')
      }
    },
    async confirm(downloadId: string, operationId: string, signal?: AbortSignal) {
      const result = await client.request<OfflineManifest>(`${downloadPath(downloadId)}confirm/`, {
        method: 'POST', body: { operation_id: operationId }, signal,
      })
      requireManifestIdentity(result.data, downloadId)
      return result
    },
  }
}
