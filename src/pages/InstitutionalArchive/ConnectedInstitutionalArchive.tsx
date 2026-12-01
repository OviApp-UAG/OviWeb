import { useState } from 'react'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { AffiliationPages } from '../AffiliationApplications/AffiliationPages'
import { useAffiliationCases } from '../AffiliationApplications/affiliationCases'
import { Pager, ResourceState } from '../Connected/ResourceState'
import { requestDate } from '../Requests/affiliationRequests'
import { archiveHref, archiveReference, matchesArchive } from './archive'
import type { ArchiveRecord, FrozenArchive } from './archive'
import styles from './InstitutionalArchive.module.css'

const sections: Readonly<Record<string, string>> = {
  IDENTIFICATION: 'Identificación', INVENTORY: 'Inventario al corte', BIRTHS: 'Partos',
  FILIATION: 'Filiación', PROCEDURES: 'Trámites', HEALTH: 'Sanidad', FINANCE: 'Finanzas',
}

const fields: Readonly<Record<string, string>> = {
  id: 'Referencia', animal_id: 'Referencia del animal', madre_id: 'Referencia de la madre',
  fecha_nacimiento: 'Fecha de nacimiento', fecha_ingreso: 'Fecha de ingreso', fecha_efectiva: 'Fecha efectiva',
  hora_efectiva: 'Hora efectiva', effective_date: 'Fecha efectiva', effective_time: 'Hora efectiva',
  kind: 'Tipo', status: 'Estado', raza_codigo: 'Raza', color_codigo: 'Color', estado_registro: 'Estado del registro',
  requested_at: 'Solicitud', resolved_at: 'Resolución', recorded_at: 'Registro', resource_type: 'Tipo de registro',
  resource_id: 'Referencia del registro', action: 'Acción', actor: 'Responsable', changes: 'Cambios', motivo: 'Motivo',
  before: 'Valor anterior', after: 'Valor registrado', field: 'Campo', before_version: 'Versión anterior',
  after_version: 'Versión registrada', no_disponible: 'Datos no disponibles', timezone: 'Zona horaria', upp: 'UPP',
  ubicacion_descriptiva: 'Ubicación descriptiva', progenitor_id: 'Progenitor', referencia_externa_id: 'Referencia externa',
}

const knownValues: Readonly<Record<string, string>> = {
  ACTIVE: 'Activo', APPROVED: 'Aprobada', PENDING: 'Pendiente', CANCELLED: 'Cancelada', REJECTED: 'Rechazada',
  WITHDRAWAL: 'Baja', AFFILIATION: 'Incorporación', BIRTH_CORRECTION: 'Corrección de nacimiento',
  MALE: 'Macho', FEMALE: 'Hembra', UNKNOWN: 'Sin determinar', CONFIRMED: 'Confirmado', ANNULLED: 'Anulado',
  CREATE: 'Alta', UPDATE: 'Actualización', RESOLVE: 'Resolución', WITHDRAW: 'Solicitud de baja', CORRECT: 'Corrección',
}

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
  const [input, setInput] = useState(initialArchiveId ?? '')
  const reference = initialArchiveId ? archiveReference(initialArchiveId) : undefined
  const [inputError, setInputError] = useState(initialArchiveId && !reference ? 'La referencia debe ser un UUID de afiliación válido.' : '')
  const [revision, setRevision] = useState(0)
  const resource = useResource<FrozenArchive>(reference
    ? `/associations/${encodeURIComponent(associationId)}/archives/${encodeURIComponent(reference)}/` : undefined, revision)
  const archive = resource.result?.data
  const verified = archive && reference && matchesArchive(archive, associationId, reference) ? archive : undefined

  return <>
    <form className={`${ui.panel} ${styles.lookup}`} onSubmit={(event) => {
      event.preventDefault()
      const normalized = archiveReference(input)
      if (!normalized) {
        setInputError('Escribe un UUID de afiliación válido.')
        return
      }
      if (normalized === reference) setRevision((current) => current + 1)
      else window.location.hash = archiveHref(associationId, normalized)
    }}>
      <label htmlFor="archive-reference">Referencia de la afiliación</label>
      <input id="archive-reference" required value={input} maxLength={60} spellCheck={false} autoComplete="off"
        aria-invalid={Boolean(inputError)} aria-describedby={inputError ? 'archive-reference-error' : undefined}
        onChange={(event) => { setInput(event.target.value); setInputError('') }} />
      <button type="submit">Consultar expediente</button>
      {inputError && <p id="archive-reference-error" role="alert">{inputError}</p>}
    </form>
    <ResourceState loading={resource.loading} error={resource.error || (archive && !verified ? 'El expediente recibido no corresponde a la afiliación solicitada.' : undefined)}
      retry={() => setRevision((current) => current + 1)} />
    {verified && <ArchiveReadout key={`${verified.id}:${revision}`} archive={verified} />}
    {reference && <p><a href="#ranchos-afiliados/archivo">Volver al archivo institucional</a></p>}
    {!reference && canListWithdrawals && <ArchivedWithdrawals associationId={associationId} />}
  </>
}

function ArchivedWithdrawals({ associationId }: { associationId: string }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const cases = useAffiliationCases(associationId, 'WITHDRAWAL', page, 'APPROVED', revision)
  return <>
    <h2>Bajas aprobadas</h2>
    <ResourceState loading={cases.loading} error={cases.error} retry={() => { setPage(1); setRevision((current) => current + 1) }} />
    {cases.rows && <>
      <RanchTable label="Expedientes de bajas aprobadas" columns={['Referencia del rancho', 'Referencia de afiliación', 'Fecha de resolución', 'Acción']}
        rows={cases.rows.map((item) => ({ id: item.id, cells: [item.ranch_id, item.resource_id,
          item.resolved_at ? <time key="date" dateTime={item.resolved_at}>{requestDate(item.resolved_at)}</time> : '—',
          <a key="archive" href={archiveHref(associationId, item.resource_id)}>Ver expediente</a>] }))} />
      {!cases.rows.length && (cases.pagination?.has_previous || cases.pagination?.has_next) && <p>Consulta otras páginas para buscar bajas aprobadas.</p>}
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
  const size = 25
  const pages = Math.max(1, Math.ceil(records.length / size))

  return <section className={`${ui.panel} ${styles.archive}`} aria-labelledby="archive-record-title">
    <h2 id="archive-record-title">{typeof title === 'string' ? title : 'Expediente histórico'}</h2>
    <dl className={styles.metadata}>
      <div><dt>Afiliación</dt><dd>{archive.affiliation.id}</dd></div>
      <div><dt>Rancho</dt><dd>{archive.affiliation.ranch_id}</dd></div>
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
          <summary>{recordTitle(record, section, (page - 1) * size + index + 1)}</summary>
          <ArchiveFields data={record} />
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

function recordTitle(record: ArchiveRecord, section: string, index: number) {
  if (typeof record.nombre === 'string' && record.nombre) return record.nombre
  if (typeof record.folio === 'string' && record.folio) return `Folio ${record.folio}`
  if (section === 'history' && typeof record.action === 'string') return dictionaryLabel(knownValues, record.action)
  if (typeof record.kind === 'string') return dictionaryLabel(knownValues, record.kind)
  return `Registro ${index}`
}

function dictionaryLabel(dictionary: Readonly<Record<string, string>>, key: string) {
  return Object.hasOwn(dictionary, key) ? dictionary[key] : key.replaceAll('_', ' ')
}

function ArchiveFields({ data }: { data: ArchiveRecord }) {
  return <dl className={styles.metadata}>{Object.entries(data).map(([key, value]) => (
    <div key={key}><dt>{dictionaryLabel(fields, key)}</dt><dd><ArchiveValue value={value} field={key} /></dd></div>
  ))}</dl>
}

function ArchiveValue({ value, field }: { value: unknown; field?: string }) {
  if (value == null || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (typeof value === 'number') return value
  if (typeof value === 'string') {
    if (field && (field.endsWith('_at') || field === 'effective_time' || field === 'hora_efectiva') && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
      return <ArchiveDate value={value} />
    }
    return field && ['action', 'kind', 'status', 'sexo', 'estado_registro'].includes(field) && Object.hasOwn(knownValues, value)
      ? knownValues[value] : value
  }
  if (Array.isArray(value)) return value.length ? <ul>{value.map((item, index) => <li key={index}><ArchiveValue value={item} /></li>)}</ul> : '—'
  if (typeof value === 'object') return <ArchiveFields data={value as ArchiveRecord} />
  return '—'
}
