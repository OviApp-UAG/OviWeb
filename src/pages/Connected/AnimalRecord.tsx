import { useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { AnimalData } from '../../api/types'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import { RanchAudit } from '../InstitutionalHistory/ConnectedInstitutionalHistory'
import { animalInventory, animalRegistry, animalSex, animalStage, dateLabel } from './animalLabels'
import { Pager, ResourceState } from './ResourceState'
import styles from './Connected.module.css'

type Treatment = { id: string; fecha_efectiva: string; producto_nombre?: string; cantidad: string | number; unidad: string;
  via: string; motivo: string; retiro_carne_dias: number | null; retiro_leche_dias: number | null }
type Assessment = { id: string; fecha_efectiva: string; resultado: string; observaciones: string; protocolo_ref: string; anulada: boolean }
type HealthAlert = { alerta_id: string; destino: string; estado: string; mensaje: string }
type HealthProduct = { id: string; version: number; nombre: string; tipo: string; unidad: string }
type RecordDetails = AnimalData & { canonical_animal_id?: string; corral_id?: string | null; corral_nombre?: string | null }
const tabs = { details: 'Ficha', history: 'Historial', treatments: 'Tratamientos', alerts: 'Alertas de retiro',
  assessments: 'Evaluación reproductiva' } as const
const specializedTabs: Partial<Record<keyof typeof tabs, string>> = { treatments: 'health.read', alerts: 'health.read', assessments: 'reproduction.read' }
const assessmentResults: Record<string, string> = { FIT: 'Apto', UNFIT: 'No apto', REEVALUATION_REQUIRED: 'Requiere reevaluación', NOT_EVALUATED: 'No evaluado' }
const withdrawalStates: Record<string, string> = { ACTIVE: 'Retiro vigente', NOT_VERIFIED: 'Pendiente de confirmar', ENDED: 'Retiro terminado', NO_RECORD: 'Sin retiro registrado' }
const withdrawalDestinations: Record<string, string> = { CARNE: 'Carne', LECHE: 'Leche' }

export function AnimalRecord({ ranchId, animal, close }: { ranchId: string; animal: AnimalData; close: () => void }) {
  const [selected, setView] = useState<keyof typeof tabs>('details')
  const { user } = useSession()
  const permissions = user?.memberships.find((entry) => entry.scope_type === 'RANCH' && entry.scope_id === ranchId)?.permissions ?? []
  const visibleTabs = (Object.keys(tabs) as (keyof typeof tabs)[]).filter((id) => {
    const permission = specializedTabs[id]
    return !permission || permissions.includes(permission)
  })
  const view = visibleTabs.includes(selected) ? selected : 'details'
  const base = `/ranches/${encodeURIComponent(ranchId)}/animals/${encodeURIComponent(animal.id)}/`
  return <section className={styles.panel} aria-labelledby="animal-record-title">
    <button type="button" className={ui.textAction} onClick={close}>Volver al rebaño</button>
    <h3 id="animal-record-title">{animal.folio ? `Ficha de ${animal.folio}` : 'Ficha de animal sin folio'}</h3>
    <div className={ui.tabs} role="group" aria-label="Secciones de la ficha">
      {visibleTabs.map((id) => <button type="button" key={id} aria-pressed={view === id}
        onClick={() => setView(id)}>{tabs[id]}</button>)}
    </div>
    {view === 'details' && <Details path={base} />}
    {view === 'history' && <RanchAudit path={`${base}history/`} />}
    {view === 'treatments' && <Treatments path={`${base}treatments/`} />}
    {view === 'alerts' && <WithdrawalAlerts ranchId={ranchId} animalId={animal.id} />}
    {view === 'assessments' && <Assessments path={`${base}reproductive-evaluations/`} ranchId={ranchId} />}
  </section>
}

function Details({ path }: { path: string }) {
  const [revision, setRevision] = useState(0)
  const resource = useResource<RecordDetails>(path, revision)
  const animal = resource.result?.data
  return <><ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {animal && <dl className={styles.facts}>{Object.entries({ Folio: animal.folio, Sexo: animalSex[animal.sexo], Raza: animal.raza_codigo,
      Color: animal.color_codigo, Etapa: animalStage[animal.etapa?.etapa ?? ''], Nacimiento: dateLabel(animal.fecha_nacimiento),
      Edad: animal.edad?.meses != null ? `${animal.edad.meses} meses${animal.edad.precision === 'ESTIMATED' ? ' (estimada)' : ''}` : undefined,
      Registro: animalRegistry[animal.estado_registro], Inventario: animalInventory[animal.estado_inventario],
      Corral: animal.corral_nombre || (animal.corral_id ? 'Asignado' : 'Sin asignar'),
      ...(animal.canonical_animal_id && animal.canonical_animal_id !== animal.id ? { Identificación: 'Ficha consolidada' } : {}),
    }).map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>}
  </>
}

function Treatments({ path }: { path: string }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [catalogOpen, setCatalogOpen] = useState(false)
  const resource = useResource<Treatment[]>(`${path}?page=${page}&page_size=25`, revision)
  return <><ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {resource.result && <><RanchTable label="Tratamientos del animal" columns={['Fecha', 'Producto', 'Dosis', 'Vía', 'Motivo', 'Retiro carne / leche (días)']}
      rows={resource.result.data.map((item) => ({ id: item.id, cells: [dateLabel(item.fecha_efectiva), item.producto_nombre || 'Producto sin nombre disponible', `${item.cantidad} ${item.unidad}`,
        item.via, item.motivo || '—', `${item.retiro_carne_dias ?? '—'} / ${item.retiro_leche_dias ?? '—'}`] }))} />
      <Pager pagination={resource.result.meta.pagination} onPage={setPage} />
      <button type="button" className={styles.action} aria-expanded={catalogOpen} onClick={() => setCatalogOpen(!catalogOpen)}>Catálogo sanitario</button>
      {catalogOpen && <HealthCatalog />}
    </>}
  </>
}

function WithdrawalAlerts({ ranchId, animalId }: { ranchId: string; animalId: string }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const resource = useResource<HealthAlert[]>(`/ranches/${encodeURIComponent(ranchId)}/alerts/?page=${page}&page_size=25&tipo=WITHDRAWAL&animal_id=${encodeURIComponent(animalId)}`, revision)
  return <><ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {resource.result && <><RanchTable label="Alertas de retiro" columns={['Destino', 'Estado', 'Observación']}
      rows={resource.result.data.map((item) => ({ id: item.alerta_id, cells: [withdrawalDestinations[item.destino] || '—', withdrawalStates[item.estado] || '—', item.mensaje || '—'] }))} />
      <Pager pagination={resource.result.meta.pagination} onPage={setPage} /></>}
  </>
}

function HealthCatalog() {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const resource = useResource<HealthProduct[]>(`/health-products/?page=${page}&page_size=25`, revision)
  return <><ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {resource.result && <><RanchTable label="Catálogo sanitario" columns={['Producto', 'Tipo', 'Unidad', 'Versión']}
      rows={resource.result.data.map((item) => ({ id: `${item.id}:${item.version}`, cells: [item.nombre, item.tipo, item.unidad, item.version] }))} />
      <Pager pagination={resource.result.meta.pagination} onPage={setPage} /></>}
  </>
}

function Assessments({ path, ranchId }: { path: string; ranchId: string }) {
  const session = useSession()
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const resource = useResource<Assessment[]>(`${path}?page=${page}&page_size=25`, revision)
  const canEvaluate = session.phase === 'authenticated' && session.user?.memberships.some((item) =>
    item.scope_type === 'RANCH' && item.scope_id === ranchId && ['PRIVATE_VET', 'ASSOCIATION_VET'].includes(item.profile) &&
    Array.isArray(item.permissions) && item.permissions.includes('reproduction.validate_aptitude'))
  return <><ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {resource.result && <><RanchTable label="Evaluaciones reproductivas" columns={['Fecha', 'Resultado', 'Protocolo', 'Observaciones', 'Estado']}
      rows={resource.result.data.map((item) => ({ id: item.id, cells: [dateLabel(item.fecha_efectiva), assessmentResults[item.resultado] ?? '—',
        item.protocolo_ref || '—', item.observaciones || '—', item.anulada ? 'Anulada' : 'Vigente'] }))} />
      <Pager pagination={resource.result.meta.pagination} onPage={setPage} /></>}
    {canEvaluate && session.user && <AssessmentForm path={path} responsibleId={session.user.id}
      onSaved={() => { setPage(1); setRevision((value) => value + 1) }} />}
  </>
}

function AssessmentForm({ path, responsibleId, onSaved }: { path: string; responsibleId: string; onSaved: () => void }) {
  const [state, setState] = useState<{ busy?: boolean; text?: string; error?: boolean }>({})
  const operation = useRef('')
  const sending = useRef(false)
  return <details><summary>Registrar evaluación veterinaria</summary>
    <form className={styles.fields} onChange={() => { operation.current = '' }} onSubmit={(event) => {
      event.preventDefault()
      if (sending.current) return
      const form = event.currentTarget
      const values = new FormData(form)
      const nextReview = values.get('proxima_revision')
      operation.current ||= crypto.randomUUID()
      sending.current = true
      setState({ busy: true })
      void apiSession.request(path, { method: 'POST', body: { operation_id: operation.current, responsable_id: responsibleId,
        fecha_efectiva: values.get('fecha_efectiva'), resultado: values.get('resultado'), protocolo_ref: values.get('protocolo_ref'),
        observaciones: values.get('observaciones'), ...(nextReview && { proxima_revision: nextReview }) } }).then(() => {
        form.reset(); operation.current = ''; setState({ text: 'Evaluación registrada.' }); onSaved()
      }, (cause: unknown) => setState({ text: cause instanceof Error ? cause.message : 'No se pudo guardar la evaluación.', error: true }))
        .finally(() => { sending.current = false })
    }}>
      <fieldset disabled={state.busy} className={styles.fields}><legend>Datos de la evaluación</legend>
        <label>Fecha de evaluación<input name="fecha_efectiva" type="date" required /></label>
        <label>Resultado<select name="resultado" required defaultValue=""><option value="">Selecciona</option>
          <option value="FIT">Apto</option><option value="UNFIT">No apto</option>
          <option value="REEVALUATION_REQUIRED">Requiere reevaluación</option><option value="NOT_EVALUATED">No evaluado</option>
        </select></label>
        <label>Referencia de protocolo<input name="protocolo_ref" required maxLength={1000} /></label>
        <label>Observaciones<textarea name="observaciones" required maxLength={2000} rows={3} /></label>
        <label>Próxima revisión<input name="proxima_revision" type="date" /></label>
        <button>{state.busy ? 'Guardando…' : 'Guardar evaluación'}</button>
      </fieldset>
    </form>
    {state.text && <p role={state.error ? 'alert' : 'status'}>{state.text}</p>}
  </details>
}
