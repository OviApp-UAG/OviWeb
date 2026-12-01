import type { ReactNode } from 'react'
import ui from '../ui/ui.module.css'
import styles from './RanchTable.module.css'

export function RanchTable({ label, columns, rows }: {
  label: string
  columns: readonly string[]
  rows: readonly { id: string; cells: readonly ReactNode[] }[]
}) {
  if (!rows.length) return <div className={ui.panel}><p className={styles.empty}>No hay registros que coincidan con esta consulta.</p></div>
  return (
    <div className={ui.panel}>
      <div className={styles.scroll} tabIndex={0} role="region" aria-label={`Consulta de ${label.toLocaleLowerCase('es-MX')}`}>
        <table className={styles.table} role="table" aria-label={label}>
          <thead role="rowgroup"><tr role="row">{columns.map((column) => <th role="columnheader" scope="col" key={column}>{column}</th>)}</tr></thead>
          <tbody role="rowgroup">
            {rows.map(({ id, cells }) => (
              <tr key={id} role="row">
                <th role="rowheader" scope="row">{cells[0]}</th>
                {cells.slice(1).map((cell, index) => <td role="cell" key={columns[index + 1]}>
                  <span className={styles.mobileLabel} aria-hidden="true">{columns[index + 1]}</span>
                  <div className={styles.value}>{cell}</div>
                </td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
