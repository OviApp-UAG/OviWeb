import { AffiliationQueue } from '../../components/AffiliationQueue/AffiliationQueue'
import type { AffiliationQueueData } from '../../components/AffiliationQueue/AffiliationQueue'
import ui from '../../components/ui/ui.module.css'
import { formatDateTime } from '../../features/association/affiliations'
import { requestHref } from '../../features/association/requests'
import styles from './AffiliationWithdrawals.module.css'

export function AffiliationWithdrawals(props: AffiliationQueueData) {
  return (
    <main className={ui.page} id="afiliaciones-bajas" tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div><h1>Solicitud de baja</h1><p>Consulta las solicitudes de salida de la asociación · Datos de demostración</p></div>
      </header>
      <AffiliationQueue {...props} kind="withdrawal"
        note={<><strong>Efecto de la baja</strong><p>Al hacerse efectiva, la asociación pierde acceso al expediente vigente y conserva el archivo histórico permitido.</p></>}
        renderDetails={({ ranch, receivedAt, deadline, reviewer, followUps }, decision) => (
          <>
            <section className={`${ui.panel} ${styles.card}`}>
              <h2>Datos de la solicitud</h2>
              <dl className={styles.metadata}>
                <div><dt>Rancho</dt><dd>{ranch.name}</dd></div>
                <div><dt>Fecha de recepción</dt><dd><time dateTime={receivedAt}>{formatDateTime(receivedAt)}</time></dd></div>
                <div><dt>Fecha límite de atención</dt><dd>{deadline ? <time dateTime={deadline}>{formatDateTime(deadline)}</time> : 'Sin registrar'}</dd></div>
                <div><dt>Responsable de atención</dt><dd>{reviewer}</dd></div>
              </dl>
              {!decision && <p className={styles.deadline}><strong>Plazo de salida</strong><br />La baja se hace efectiva al confirmarse o, si no hay respuesta, al cumplirse cinco días hábiles desde la recepción.</p>}
            </section>
            <section className={`${ui.panel} ${styles.card}`}>
              <h2>{decision ? 'Seguimiento registrado' : 'Solicitudes que requieren seguimiento'}</h2>
              {followUps.length ? (
                <ul className={styles.followUps}>
                  {followUps.map((item) => <li key={item.id}><strong><a href={requestHref(item.id)}>{item.reference}</a> · {item.title}</strong><p>{decision?.followUps[item.id] ?? item.status}</p></li>)}
                </ul>
              ) : <p>No hay trámites pendientes de seguimiento.</p>}
            </section>
          </>
        )} />
    </main>
  )
}
