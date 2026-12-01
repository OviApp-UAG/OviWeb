import type { ReactNode } from 'react'
import ui from '../ui/ui.module.css'
import styles from './RanchTable.module.css'

export function RanchTable({ label, columns, rows }: {
  label: string
  columns: readonly string[]
  rows: readonly { id: string; cells: readonly ReactNode[] }[]
}) {
  return (
    <div className={ui.panel}>
      <div className={styles.scroll} role="region" aria-label={label} tabIndex={0}>
        <table className={styles.table}>
          <thead><tr>{columns.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
          <tbody>
            {rows.map(({ id, cells }) => (
              <tr key={id}>
                <th scope="row">{cells[0]}</th>
                {cells.slice(1).map((cell, index) => <td key={columns[index + 1]}>{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className={styles.empty}>No hay resultados para mostrar.</p>}
    </div>
  )
}
