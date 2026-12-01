import type { Pagination } from '../../api/types'
import styles from './Connected.module.css'

export function ResourceState({ loading, error, retry }: { loading: boolean; error?: string; retry: () => void }) {
  return <>{loading && <p role="status">Cargando información…</p>}{error && <div role="alert" className={styles.error}><p>{error}</p><button type="button" onClick={retry}>Volver a consultar</button></div>}</>
}
export function Pager({ pagination, onPage, showResultCount = true }: { pagination?: Pagination; onPage: (page: number) => void; showResultCount?: boolean }) {
  if (!pagination) return null
  return <nav className={styles.pager} aria-label="Paginación"><button type="button" disabled={!pagination.has_previous} onClick={() => onPage(pagination.page - 1)}>Anterior</button><span>Página {pagination.page} de {pagination.total_pages}{showResultCount && ` · ${pagination.total_items} resultados`}</span><button type="button" disabled={!pagination.has_next} onClick={() => onPage(pagination.page + 1)}>Siguiente</button></nav>
}
