import { useRef, useState } from 'react'
import { apiSession } from '../../api/browserSession'
import { useResource } from '../../api/useResource'
import { useSession } from '../../api/useSession'
import type { AnimalData } from '../../api/types'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import { RanchAudit } from '../InstitutionalHistory/ConnectedInstitutionalHistory'
import { Pager, ResourceState } from './ResourceState'
import styles from './Connected.module.css'

type Treatment = { id: string; fecha_efectiva: string; producto_id: string; cantidad: string | number; unidad: string;
  via: string; motivo: string; retiro_carne_dias: number | null; retiro_leche_dias: number | null }
type Assessment = { id: string; fecha_efectiva: string; resultado: string; observaciones: string; protocolo_ref: string; anulada: boolean }
type HealthAlert = { alerta_id: string; destino: string; estado: string; mensaje: string }
type HealthProduct = { id: string; version: number; nombre: string; tipo: string; unidad: string }
type RecordDetails = AnimalData & { canonical_animal_id?: string; corral_id?: string | null }
const tabs = { details: 'Ficha', history: 'Historial', treatments: 'Tratamientos', alerts: 'Alertas de retiro',
  assessments: 'Evaluación reproductiva' } as const

export function AnimalRecord({ ranchId, animal, close }: { ranchId: string; animal: AnimalData; close: () => void }) {
  const [view, setView] = useState<keyof typeof tabs>('details')
  const base = `/ranches/${encodeURIComponent(ranchId)}/animals/${encodeURIComponent(animal.id)}/`
  return <section className={styles.panel} aria-labelledby="animal-record-title">
    <div className={styles.pager}><h2 id="animal-record-title">Expediente · {animal.folio ?? animal.id}</h2>
      <button type="button" onClick={close}>Cerrar expediente</button></div>
    <div className={styles.pager} role="group" aria-label="Secciones del expediente">
      {Object.entries(tabs).map(([id, name]) => <button type="button" key={id} aria-pressed={view === id}
        onClick={() => setView(id as keyof typeof tabs)}>{name}</button>)}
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
    {animal && <dl className={styles.facts}>{Object.entries({ Folio: animal.folio, Raza: animal.raza_codigo,
      Color: animal.color_codigo, Etapa: animal.etapa?.etapa, 'Nacimiento': animal.fecha_nacimiento,
      'Edad (meses)': animal.edad?.meses, Registro: animal.estado_registro, Inventario: animal.estado_inventario,
      'Corral': animal.corral_id, 'Identidad canónica': animal.canonical_animal_id }).map(([label, value]) =>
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
      rows={resource.result.data.map((item) => ({ id: item.id, cells: [item.fecha_efectiva, item.producto_id, `${item.cantidad} ${item.unidad}`,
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
      rows={resource.result.data.map((item) => ({ id: item.alerta_id, cells: [item.destino, item.estado, item.mensaje || '—'] }))} />
      <Pager pagination={resource.result.meta.pagination} onPage={setPage} /></>}
  </>
}

function HealthCatalog() {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const resource = useResource<HealthProduct[]>(`/health-products/?page=${page}&page_size=25`, revision)
  return <><ResourceState {...resource} retry={() => setRevision((value) => value + 1)} />
    {resource.result && <><RanchTable label="Catálogo sanitario" columns={['Producto', 'Tipo', 'Unidad', 'Versión', 'Referencia']}
      rows={resource.result.data.map((item) => ({ id: `${item.id}:${item.version}`, cells: [item.nombre, item.tipo, item.unidad, item.version, item.id] }))} />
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
      rows={resource.result.data.map((item) => ({ id: item.id, cells: [item.fecha_efectiva, item.resultado,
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
