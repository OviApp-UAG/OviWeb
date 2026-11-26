import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'

export function DuplicateReviews() {
  return (
    <main id="posibles-duplicados" className={ui.page} tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div><h1>Posibles duplicados</h1><p>Partos pendientes de revisión por coincidencias de registro.</p></div>
      </header>
      <nav className={ui.sectionNav} aria-label="Bandejas de revisión">
        <a href="#solicitudes">Solicitudes</a>
        <a href="#solicitudes/duplicados" aria-current="page">Posibles duplicados</a>
      </nav>
      <RanchTable label="Revisiones de posibles partos duplicados" columns={['Rancho', 'Madre', 'Primer registro', 'Registro en revisión', 'Estado', 'Acción']} rows={[]} />
    </main>
  )
}
