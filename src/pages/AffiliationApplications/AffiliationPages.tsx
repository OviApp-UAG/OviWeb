import type { Pagination } from '../../api/types'
import styles from '../Connected/Connected.module.css'

export function AffiliationPages({ pagination, onPage }: { pagination?: Pagination; onPage: (page: number) => void }) {
  if (!pagination || pagination.total_pages <= 1) return null
  return <nav className={styles.pager} aria-label="Paginación de trámites de afiliación">
    <button type="button" disabled={!pagination.has_previous} onClick={() => onPage(pagination.page - 1)}>Anterior</button>
    <span>Página {pagination.page} de {pagination.total_pages}</span>
    <button type="button" disabled={!pagination.has_next} onClick={() => onPage(pagination.page + 1)}>Siguiente</button>
  </nav>
}
