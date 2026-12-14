import type { ReactNode } from 'react'
import { cx } from './ui'

export interface Column<T> {
  key: string
  header: string
  render: (row: T) => ReactNode
  className?: string
  /** Hide on the mobile card layout. */
  mobileHidden?: boolean
  /** Used as the card title on mobile. */
  primary?: boolean
}

/** Table on ≥md screens, stacked cards on small screens — never a horizontally overflowing table. */
export function DataTable<T>({ rows, columns, rowKey, onRowClick, empty }: {
  rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; onRowClick?: (r: T) => void; empty?: ReactNode
}) {
  if (rows.length === 0) return <>{empty}</>
  const primary = columns.find((c) => c.primary) ?? columns[0]
  return (
    <>
      <table className="hidden w-full text-sm md:table">
        <thead>
          <tr className="border-b border-line text-start text-xs text-muted">
            {columns.map((c) => <th key={c.key} scope="col" className={cx('px-4 py-3 text-start font-medium', c.className)}>{c.header}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={rowKey(r)} onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={cx('transition-colors', onRowClick && 'cursor-pointer hover:bg-paper')}>
              {columns.map((c) => <td key={c.key} className={cx('px-4 py-3 align-middle', c.className)}>{c.render(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="divide-y divide-line md:hidden">
        {rows.map((r) => (
          <li key={rowKey(r)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cx('px-4 py-4', onRowClick && 'cursor-pointer active:bg-paper')}>
            <div className="text-base font-medium">{primary.render(r)}</div>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
              {columns.filter((c) => c !== primary && !c.mobileHidden).map((c) => (
                <div key={c.key} className="min-w-0">
                  <dt className="text-xs text-muted">{c.header}</dt>
                  <dd className="truncate">{c.render(r)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  )
}
