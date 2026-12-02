import { useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { AffiliationPages } from '../AffiliationApplications/AffiliationPages'
import { useAffiliationCases } from '../AffiliationApplications/affiliationCases'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { isInternalReference, ranchDate, requestDate } from '../Requests/affiliationRequests'
import { archiveHref, archiveReference, matchesArchive } from './archive'
import type { ArchiveRecord, FrozenArchive } from './archive'
import styles from './InstitutionalArchive.module.css'

const sections: Readonly<Record<string, string>> = {
  IDENTIFICATION: 'Identificación', INVENTORY: 'Inventario al corte', BIRTHS: 'Partos',
  FILIATION: 'Filiación', PROCEDURES: 'Trámites', HEALTH: 'Sanidad', FINANCE: 'Finanzas',
}

const fields: Readonly<Record<string, string>> = {
  animal_id: 'Folio del animal', madre_id: 'Folio de la madre', mother_id: 'Folio de la madre', folio: 'Folio', sexo: 'Sexo',
  fecha_nacimiento: 'Fecha de nacimiento', fecha_ingreso: 'Fecha de ingreso', fecha_efectiva: 'Fecha efectiva',
  hora_efectiva: 'Hora efectiva', effective_date: 'Fecha efectiva', effective_time: 'Hora efectiva',
  kind: 'Tipo', status: 'Estado', raza_codigo: 'Raza', color_codigo: 'Color', estado_registro: 'Estado del registro',
  requested_at: 'Solicitud', resolved_at: 'Resolución', recorded_at: 'Registro', fecha_registro: 'Fecha de registro', resource_type: 'Tipo de registro',
  action: 'Acción', actor: 'Responsable', actor_type: 'Tipo de responsable', changes: 'Cambios', motivo: 'Motivo',
  before: 'Valor anterior', after: 'Valor registrado', field: 'Campo',
  no_disponible: 'Datos no disponibles', timezone: 'Zona horaria', upp: 'UPP', estado: 'Estado',
  ubicacion_descriptiva: 'Ubicación descriptiva', progenitor_id: 'Progenitor', referencia_externa_id: 'Referencia externa',
  nacidos_vivos: 'Nacidos vivos', mortinatos: 'Nacidos muertos', rol: 'Parentesco', tipo: 'Tipo', certeza: 'Certeza',
}

const knownValues: Readonly<Record<string, string>> = {
  ACTIVE: 'Activo', APPROVED: 'Aprobada', PENDING: 'Pendiente', CANCELLED: 'Cancelada', REJECTED: 'Rechazada',
  WITHDRAWAL: 'Baja', AFFILIATION: 'Incorporación', BIRTH_CORRECTION: 'Corrección de nacimiento',
  MALE: 'Macho', FEMALE: 'Hembra', UNKNOWN: 'Sin determinar', CONFIRMED: 'Confirmado', ANNULLED: 'Anulado',
  CREATE: 'Alta', UPDATE: 'Actualización', RESOLVE: 'Resolución', WITHDRAW: 'Solicitud de baja', CORRECT: 'Corrección',
  INTERNAL: 'Animal registrado', EXTERNAL: 'Animal externo', PRESUMED: 'Presunto',
  DECLARED: 'Declarada', DOCUMENTED: 'Documentada', GENETICALLY_VERIFIED: 'Verificada por genética',
  FATHER: 'Padre', MOTHER: 'Madre', PARTO: 'Parto', ANIMAL: 'Animal', AFILIACION: 'Afiliación',
  SYSTEM: 'Sistema', USER: 'Usuario',
}

const animalFields = new Set(['animal_id', 'madre_id', 'mother_id', 'progenitor_id', 'parent_id'])
const internalFields = new Set(['id', 'resource_id', 'ranch_id', 'association_id', 'afiliacion_id', 'scope',
  'actor_id', 'resolution_id', 'operation_id', 'request_id', 'version', 'before_version', 'after_version', 'schema_version'])

export function ConnectedInstitutionalArchive({ associationId, initialArchiveId }: { associationId?: string; initialArchiveId?: string }) {
  const { user, phase, generation } = useSession()
  if (phase !== 'authenticated') return null
  const permissions = user?.memberships.find((item) => item.scope_type === 'ASSOCIATION' && item.scope_id === associationId)?.permissions
  const grants = Array.isArray(permissions) ? permissions : []

  return <main id="archivo-institucional" className={ui.page} tabIndex={-1}>
    <header className={ui.pageHeader}><div><h1>Archivo institucional</h1><p>Expedientes históricos autorizados con el corte de la baja.</p></div></header>
    <nav className={ui.sectionNav} aria-label="Expedientes institucionales">
      <a href="#ranchos-afiliados">Ranchos afiliados</a>
      <a href="#ranchos-afiliados/archivo" aria-current="page">Archivo institucional</a>
    </nav>
    {associationId && grants.includes('affiliation.read_frozen_archive') ? (
      <ArchiveBrowser key={`${user?.id}:${generation}:${associationId}:${initialArchiveId}`} associationId={associationId}
        initialArchiveId={initialArchiveId} canListWithdrawals={grants.includes('affiliation.resolve')} />
    ) : <p>{associationId ? 'Tu perfil no tiene permiso para consultar estos expedientes.' : 'Selecciona una asociación autorizada para consultar el archivo.'}</p>}
  </main>
}

function ArchiveBrowser({ associationId, initialArchiveId, canListWithdrawals }: {
  associationId: string; initialArchiveId?: string; canListWithdrawals: boolean
}) {
  const [input, setInput] = useState('')
  const reference = initialArchiveId ? archiveReference(initialArchiveId) : undefined
  const [inputError, setInputError] = useState('')
  const [revision, setRevision] = useState(0)
  const resource = useResource<FrozenArchive>(reference
    ? `/associations/${encodeURIComponent(associationId)}/archives/${encodeURIComponent(reference)}/` : undefined, revision)
  const archive = resource.result?.data
  const verified = archive && reference && matchesArchive(archive, associationId, reference) ? archive : undefined

  return <>
    {initialArchiveId && !reference && <p role="alert">El enlace al expediente está incompleto.</p>}
    {!reference && canListWithdrawals && <ArchivedWithdrawals associationId={associationId} />}
    {!reference && !canListWithdrawals && <p>Para abrir un expediente, usa el enlace que te compartió tu asociación.</p>}
    {!reference && <details className={styles.advancedLookup}>
      <summary>Abrir con una referencia de afiliación</summary>
      <form className={`${ui.panel} ${styles.lookup}`} onSubmit={(event) => {
        event.preventDefault()
        const normalized = archiveReference(input)
        if (!normalized) {
          setInputError('Copia la referencia completa de la afiliación.')
          return
        }
        window.location.hash = archiveHref(associationId, normalized)
      }}>
        <label htmlFor="archive-reference">Referencia de la afiliación</label>
        <input id="archive-reference" required value={input} maxLength={60} spellCheck={false} autoComplete="off"
          aria-invalid={Boolean(inputError)} aria-describedby={inputError ? 'archive-reference-error' : undefined}
          onChange={(event) => { setInput(event.target.value); setInputError('') }} />
        <button type="submit">Consultar expediente</button>
        {inputError && <p id="archive-reference-error" role="alert">{inputError}</p>}
      </form>
    </details>}
    <ResourceState loading={resource.loading} error={resource.error || (resource.result && !verified ? 'El expediente recibido no corresponde a la afiliación solicitada.' : undefined)}
      retry={() => setRevision((current) => current + 1)} />
    {verified && <ArchiveReadout key={`${verified.id}:${revision}`} archive={verified} />}
    {reference && <p><a href="#ranchos-afiliados/archivo">Volver al archivo institucional</a></p>}
  </>
}

function ArchivedWithdrawals({ associationId }: { associationId: string }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const cases = useAffiliationCases(associationId, 'WITHDRAWAL', page, 'APPROVED', revision)
  const hasOtherPages = cases.pagination?.has_previous || cases.pagination?.has_next
  return <>
    <h2>Bajas aprobadas</h2>
    <ResourceState loading={cases.loading} error={cases.error} retry={() => { setPage(1); setRevision((current) => current + 1) }} />
    {cases.rows && <>
      {!cases.rows.length && hasOtherPages ? <p>No hay bajas aprobadas en esta página.</p> :
        <RanchTable label="Expedientes de bajas aprobadas" columns={['Rancho', 'Fecha de baja', 'Acción']}
        rows={cases.rows.map((item) => ({ id: item.id, cells: [item.ranch_name || 'Nombre no disponible',
          item.resolved_at ? <time key="date" dateTime={item.resolved_at}>{requestDate(item.resolved_at)}</time> : '—',
          <a key="archive" href={archiveHref(associationId, item.resource_id)}>Ver expediente</a>] }))} />}
      <AffiliationPages pagination={cases.pagination} onPage={setPage} />
    </>}
  </>
}

function ArchiveReadout({ archive }: { archive: FrozenArchive }) {
  const permitted = archive.shared_sections.filter((name) => archive.content.sections?.[name])
  const title = permitted.includes('IDENTIFICATION') ? archive.content.sections?.IDENTIFICATION?.records[0]?.nombre : undefined
  const [section, setSection] = useState(permitted[0] ?? 'history')
  const [page, setPage] = useState(1)
  const current = section === 'history' ? undefined : archive.content.sections?.[section]
  const records = section === 'history' ? archive.content.history ?? [] : current?.records ?? []
  const folios = new Map<string, string>()
  for (const item of permitted.includes('INVENTORY') ? archive.content.sections?.INVENTORY?.records ?? [] : []) {
    if (typeof item.animal_id === 'string' && typeof item.folio === 'string' && item.folio) folios.set(item.animal_id, item.folio)
  }
  const size = 25
  const pages = Math.max(1, Math.ceil(records.length / size))

  return <section className={`${ui.panel} ${styles.archive}`} aria-labelledby="archive-record-title">
    <h2 id="archive-record-title">{typeof title === 'string' ? title : 'Expediente histórico'}</h2>
    <dl className={styles.metadata}>
      <div><dt>Afiliación desde</dt><dd><ArchiveDate value={archive.affiliation.active_from} /></dd></div>
      <div><dt>Baja efectiva</dt><dd><ArchiveDate value={archive.affiliation.ended_at} /></dd></div>
      <div><dt>Corte del expediente</dt><dd><ArchiveDate value={archive.snapshot_at} /></dd></div>
    </dl>
    <div className={ui.tabs} role="group" aria-label="Contenido del expediente">
      {[...permitted, 'history'].map((name) => <button type="button" key={name} aria-pressed={section === name}
        onClick={() => { setSection(name); setPage(1) }}>{name === 'history' ? 'Historial al corte' : dictionaryLabel(sections, name)}</button>)}
    </div>
    {current?.status === 'NOT_AVAILABLE' ? <p>Sección no disponible al corte.</p> : records.length ? <>
      {records.slice((page - 1) * size, page * size).map((record, index) => (
        <details className={styles.record} key={`${page}:${index}`} open={records.length === 1 || undefined}>
          <summary>{recordTitle(record, section, folios)}</summary>
          <ArchiveFields data={record} folios={folios} />
        </details>
      ))}
      {pages > 1 && <Pager pagination={{ page, page_size: size, total_items: records.length,
        total_pages: pages, has_next: page < pages, has_previous: page > 1 }} onPage={setPage} />}
    </> : <p>No hay registros disponibles para esta sección.</p>}
  </section>
}

function ArchiveDate({ value }: { value: string | null }) {
  return value ? <time dateTime={value}>{requestDate(value)}</time> : '—'
}

function recordTitle(record: ArchiveRecord, section: string, folios: ReadonlyMap<string, string>) {
  if (typeof record.nombre === 'string' && record.nombre) return record.nombre
  if (typeof record.folio === 'string' && record.folio) return `Folio ${record.folio}`
  if (section === 'BIRTHS' && typeof record.fecha_efectiva === 'string') return `Parto del ${ranchDate(record.fecha_efectiva)}`
  if (typeof record.animal_id === 'string' && folios.has(record.animal_id)) return `Folio ${folios.get(record.animal_id)}`
  if (section === 'history' && typeof record.action === 'string') {
    const action = dictionaryLabel(knownValues, record.action)
    return typeof record.fecha_registro === 'string' ? `${action} · ${requestDate(record.fecha_registro)}` : action
  }
  if (typeof record.kind === 'string') return dictionaryLabel(knownValues, record.kind)
  return 'Ver registro'
}

function dictionaryLabel(dictionary: Readonly<Record<string, string>>, key: string) {
  return Object.hasOwn(dictionary, key) ? dictionary[key] : key.replaceAll('_', ' ')
}

function ArchiveFields({ data, folios }: { data: ArchiveRecord; folios: ReadonlyMap<string, string> }) {
  return <dl className={styles.metadata}>{Object.entries(data).filter(([key, value]) =>
    !internalFields.has(key) && !(key === 'animal_id' && typeof data.folio === 'string' && data.folio) &&
    !(value === null && ['progenitor_id', 'referencia_externa_id'].includes(key))).map(([key, value]) => (
    <div key={key}><dt>{dictionaryLabel(fields, key)}</dt><dd><ArchiveValue value={value}
      field={(key === 'before' || key === 'after') && typeof data.field === 'string' ? data.field : key} folios={folios} /></dd></div>
  ))}</dl>
}

function ArchiveValue({ value, field, folios }: { value: unknown; field?: string; folios: ReadonlyMap<string, string> }) {
  if (value == null || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (typeof value === 'number') return value
  if (typeof value === 'string') {
    if (isInternalReference(value)) return (field && animalFields.has(field) && folios.get(value)) || 'Dato no disponible'
    if (field === 'field' || field === 'no_disponible') return dictionaryLabel(fields, value)
    if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
      return <ArchiveDate value={value} />
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return ranchDate(value)
    return field && ['action', 'kind', 'status', 'sexo', 'estado_registro', 'estado', 'rol', 'tipo', 'certeza', 'resource_type', 'actor_type'].includes(field) && Object.hasOwn(knownValues, value)
      ? knownValues[value] : value
  }
  if (Array.isArray(value)) return value.length ? <ul>{value.map((item, index) => <li key={index}><ArchiveValue value={item} field={field} folios={folios} /></li>)}</ul> : '—'
  if (typeof value === 'object') return <ArchiveFields data={value as ArchiveRecord} folios={folios} />
  return '—'
}
