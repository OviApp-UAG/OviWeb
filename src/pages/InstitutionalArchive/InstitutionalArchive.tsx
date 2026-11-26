import { RanchTable } from '../../components/RanchTable/RanchTable'
import ui from '../../components/ui/ui.module.css'

export function InstitutionalArchive() {
  return (
    <main id="archivo-institucional" className={ui.page} tabIndex={-1}>
      <header className={ui.pageHeader}>
        <div><h1>Archivo institucional</h1><p>Expedientes históricos autorizados con el corte de la baja.</p></div>
      </header>
      <nav className={ui.sectionNav} aria-label="Expedientes institucionales">
        <a href="#ranchos-afiliados">Ranchos afiliados</a>
        <a href="#ranchos-afiliados/archivo" aria-current="page">Archivo institucional</a>
      </nav>
      <RanchTable label="Expedientes históricos autorizados" columns={['Rancho', 'Afiliación', 'Fecha efectiva de baja', 'Corte del expediente', 'Acción']} rows={[]} />
    </main>
  )
}
