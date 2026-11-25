import { AffiliationQueue } from '../../components/AffiliationQueue/AffiliationQueue'
import type { AffiliationQueueData } from '../../components/AffiliationQueue/AffiliationQueue'
import ui from '../../components/ui/ui.module.css'
import { formatDateTime } from '../../features/association/affiliations'
import styles from './AffiliationApplications.module.css'

export function AffiliationApplications(props: AffiliationQueueData) {
  return (
    <main className={ui.page} id="afiliaciones-incorporaciones" tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div><h1>Solicitud de incorporación</h1><p>Revisa las solicitudes de afiliación · Datos de demostración</p></div>
      </header>
      <AffiliationQueue {...props} kind="application"
        note={<><strong>Alcance de la afiliación</strong><p>La propiedad permanece con el productor. La asociación accede al expediente institucional autorizado.</p></>}
        renderDetails={({ ranch, receivedAt }) => (
          <section className={`${ui.panel} ${styles.details}`}>
            <h2>Datos de la solicitud</h2>
            <dl className={styles.metadata}>
              <div><dt>Rancho</dt><dd>{ranch.name}</dd></div>
              <div><dt>Responsable</dt><dd>{ranch.owner}</dd></div>
              <div><dt>Ubicación general</dt><dd>{ranch.municipality}</dd></div>
              <div><dt>Fecha de solicitud</dt><dd><time dateTime={receivedAt}>{formatDateTime(receivedAt)}</time></dd></div>
            </dl>
            <h3>Información que se compartirá</h3>
            <ul>
              <li>Datos generales del rancho y contacto responsable.</li>
              <li>Información de afiliación y registros autorizados.</li>
              <li>Datos del expediente incluidos en el consentimiento.</li>
            </ul>
            <h3>Condiciones aceptadas por el solicitante</h3>
            <ul>
              <li>Aceptó el uso de la información indicada.</li>
              <li>Reconoció el alcance de la afiliación.</li>
              <li>Confirmó sus facultades para representar al rancho.</li>
            </ul>
          </section>
        )} />
    </main>
  )
}
