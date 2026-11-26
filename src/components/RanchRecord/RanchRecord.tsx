import { useState } from 'react'
import { AnimalGenealogy } from '../AnimalGenealogy/AnimalGenealogy'
import type { AuthorizedAncestor } from '../AnimalGenealogy/AnimalGenealogy'
import { RanchTable } from '../RanchTable/RanchTable'
import ui from '../ui/ui.module.css'
import { formatDate, formatDateTime } from '../../features/association/affiliations'
import type { AffiliationCase, AffiliationDecision, Animal, Ranch } from '../../features/association/affiliations'
import type { AssociationRequest } from '../../features/association/requests'
import { requestHref } from '../../features/association/requests'
import styles from './RanchRecord.module.css'

const sections = ['Resumen', 'Inventario', 'Nacimientos', 'Genealogía', 'Solicitudes', 'Historial de afiliación'] as const
const inventoryColumns = ['Folio', 'Sexo', 'Raza', 'Etapa', 'Estado', 'Fecha de nacimiento']

export function RanchRecord({ ranch, withdrawal, withdrawalCase, animals, requests, ancestorsByAnimal }: {
  ranch: Ranch; withdrawal?: AffiliationDecision; withdrawalCase?: AffiliationCase
  animals: readonly Animal[]; requests: readonly AssociationRequest[]
  ancestorsByAnimal?: Readonly<Record<string, readonly AuthorizedAncestor[]>>
}) {
  const [section, setSection] = useState<(typeof sections)[number]>('Inventario')
  const [animalId, setAnimalId] = useState<string>()
  const archived = ranch.status === 'Baja efectiva'
  const animal = animals.find(({ id }) => id === animalId)
  const visibleSections = archived ? ['Historial de afiliación'] as const : sections
  const current = archived ? 'Historial de afiliación' : section

  return (
    <div className={`${ui.panel} ${styles.record}`}>
      <header className={styles.heading}>
        <div><h3>{ranch.name}</h3><p>{ranch.municipality}</p></div>
        <span>{ranch.status}</span>
      </header>
      <dl className={styles.metadata}>
        <div><dt>Fecha de incorporación</dt><dd>{ranch.affiliationDate ? formatDate(ranch.affiliationDate) : 'Sin registrar'}</dd></div>
        <div><dt>Técnico responsable</dt><dd>{ranch.technician ?? 'Sin asignar'}</dd></div>
      </dl>
      <p className={styles.note}>{archived ? 'Archivo institucional · Historial de la afiliación' : 'Consulta institucional · Información compartida de solo lectura'}</p>
      <div className={`${ui.tabs} ${styles.tabs}`} role="group" aria-label="Secciones del expediente">
        {visibleSections.map((label) => <button type="button" key={label} aria-pressed={current === label} onClick={() => setSection(label)}>{label}</button>)}
      </div>
      <div className={styles.content}>
        {current === 'Resumen' && (
          <><h4>Información del rancho</h4><dl className={styles.metadata}><div><dt>Responsable del rancho</dt><dd>{ranch.owner}</dd></div><div><dt>Estado de afiliación</dt><dd>{ranch.status}</dd></div></dl></>
        )}
        {current === 'Inventario' && (
          <>
            <h4>Inventario compartido</h4>
            <RanchTable label="Inventario compartido" columns={inventoryColumns} rows={animals.map((item) => ({
              id: item.id,
              cells: [<button key="animal" className={ui.textAction} type="button" aria-pressed={animal?.id === item.id} onClick={() => setAnimalId(item.id)}>{item.id}</button>,
                item.sex, item.breed, item.stage, item.status ?? '—', item.bornAt ? formatDate(item.bornAt) : 'No registrada'],
            }))} />
            <div className={styles.cards}>
              {animal && (
                <section className={styles.note} aria-label="Ficha individual">
                  <h4>Ficha individual · {animal.id}</h4>
                  <p>{animal.sex} · {animal.breed} · {animal.stage}</p>
                  <p>Madre: {animal.mother ?? 'No compartida'} · Padre: {animal.father ?? 'No compartido'}</p>
                  {animal.tag && <p>Arete: {animal.tag}</p>}
                  {animal.birthWeight && <p>Peso al nacimiento: {animal.birthWeight}</p>}
                  {animal.birthType && <p>Tipo de parto: {animal.birthType}</p>}
                </section>
              )}
              <section className={styles.note}><h4>Información adicional</h4><p>Solo se muestran los datos autorizados por el productor.</p></section>
            </div>
          </>
        )}
        {current === 'Nacimientos' && (
          <>
            <h4>Nacimientos compartidos</h4>
            <RanchTable label="Nacimientos compartidos" columns={['Folio', 'Fecha de nacimiento', 'Madre']} rows={animals.flatMap((item) => item.bornAt ? [{
              id: item.id, cells: [item.id, formatDate(item.bornAt), item.mother ?? 'No compartida'],
            }] : [])} />
          </>
        )}
        {current === 'Genealogía' && (
          <>
            <h4>Genealogía compartida</h4>
            <label className={styles.animalFilter}>
              Animal
              <select value={animal?.id ?? ''} onChange={(event) => setAnimalId(event.target.value)} disabled={!animals.length}>
                <option value="">{animals.length ? 'Selecciona un animal' : 'Sin animales disponibles'}</option>
                {animals.map(({ id }) => <option key={id} value={id}>{id}</option>)}
              </select>
            </label>
            {animal && <AnimalGenealogy animalLabel={animal.id} ancestors={ancestorsByAnimal?.[animal.id]} />}
          </>
        )}
        {current === 'Solicitudes' && (
          <>
            <h4>Solicitudes del rancho</h4>
            <RanchTable label="Solicitudes del rancho" columns={['Folio', 'Solicitud', 'Estado']} rows={requests.map((request) => ({
              id: request.id,
              cells: [<a key="request" href={requestHref(request.id)}>{request.reference}</a>, request.title, request.resolution?.result ?? 'Pendiente'],
            }))} />
            {withdrawalCase && <p>Solicitud de baja recibida el {formatDate(withdrawalCase.receivedAt)}. <a href="#afiliaciones/bajas">Consultar bandeja de bajas</a></p>}
          </>
        )}
        {current === 'Historial de afiliación' && (
          <>
            <h4>Historial de afiliación</h4>
            <ul className={styles.history}>
              {ranch.affiliationDate && <li><time dateTime={ranch.affiliationDate}>{formatDate(ranch.affiliationDate)}</time> · Incorporación registrada</li>}
              {withdrawal && <li><time dateTime={withdrawal.at}>{formatDateTime(withdrawal.at)}</time> · {withdrawal.result}</li>}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
