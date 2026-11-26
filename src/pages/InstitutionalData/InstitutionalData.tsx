import { dataRoutes } from '../../app/routes'
import type { DataView } from '../../app/routes'
import { PortalForm } from '../../components/PortalForm/PortalForm'
import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'
import styles from './InstitutionalData.module.css'

const results = {
  indicators: { label: 'Indicadores del rancho', columns: ['Indicador', 'Resultado', 'Numerador', 'Denominador', 'Cobertura y calidad', 'Corte'] },
  inventory: { label: 'Inventario por corte', columns: ['Dimensión', 'Categoría', 'Total', 'Provisionales', 'Corte'] },
  exports: { label: 'Exportaciones preparadas', columns: ['Rancho', 'Corte', 'Secciones', 'Archivos', 'Estado'] },
  offline: { label: 'Copias en este dispositivo', columns: ['Rancho', 'Fecha de copia', 'Secciones', 'Tamaño', 'Vigencia', 'Estado'] },
}

export function InstitutionalData({ view }: { view: DataView }) {
  const { label, columns } = results[view]
  const readsByDate = view !== 'offline'
  const choosesSections = view === 'exports' || view === 'offline'
  const action = view === 'exports' ? 'Preparar exportación' : view === 'offline' ? 'Preparar descarga' : 'Consultar'
  return (
    <main id="datos" className={ui.page} tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div><h1>Reportes y datos</h1><p>Consulta y descarga información compartida por rancho.</p></div>
      </header>
      <nav className={ui.sectionNav} aria-label="Secciones de reportes y datos">
        {Object.entries(dataRoutes).map(([href, item]) => (
          <a key={href} href={href} aria-current={view === item.view ? 'page' : undefined}>{item.label}</a>
        ))}
      </nav>
      <section className={`${ui.panel} ${styles.filters}`} aria-labelledby="data-selection-title">
        <h2 id="data-selection-title">{choosesSections ? 'Seleccionar información' : 'Ámbito de consulta'}</h2>
        <PortalForm key={view} action={action} unavailable="No hay ranchos autorizados disponibles para seleccionar.">
          <div className={styles.fields}>
            <label>Rancho<select><option value="">Sin ranchos disponibles</option></select></label>
            {view === 'indicators' && <>
              <label>Desde<input type="date" /></label>
              <label>Hasta<input type="date" /></label>
            </>}
            {readsByDate && <label>Fecha de corte<input type="date" /></label>}
            {choosesSections && <label>Secciones<select multiple size={2} /></label>}
          </div>
          {view === 'offline' && <label><input type="checkbox" /> Incluir fotos autorizadas</label>}
        </PortalForm>
      </section>
      <section className={styles.results} aria-labelledby="data-results-title">
        <h2 id="data-results-title">{label}</h2>
        {view === 'offline' && <p>Las copias autorizadas son de solo lectura y su vigencia es de hasta siete días.</p>}
        <RanchTable label={label} columns={columns} rows={[]} />
      </section>
    </main>
  )
}
