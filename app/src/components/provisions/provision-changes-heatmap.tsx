'use client'

import { useMemo } from 'react'
import type { ChangeWithContext } from '@/lib/actions/changes'

interface ProvisionChangesHeatmapProps {
  changes: ChangeWithContext[]
}

const MONTHS = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic']

// The more Changes in a month, the stronger the green
function getColor(count: number): string {
  if (count === 0) return 'hsl(var(--muted))'
  if (count === 1) return 'hsl(var(--positive) / 0.4)'
  if (count === 2) return 'hsl(var(--positive) / 0.7)'
  return 'hsl(var(--positive))'
}

export function ProvisionChangesHeatmap({ changes }: ProvisionChangesHeatmapProps) {
  // Build the heatmap data
  const { years, changesByCell } = useMemo(() => {
    // Group changes by year-month
    const cellChanges = new Map<string, ChangeWithContext[]>() // "YYYY-MM" -> changes

    changes.forEach((change) => {
      const date = change.date || change.createdAt
      if (!date) return

      const d = new Date(date)
      const year = d.getFullYear()
      const month = d.getMonth() // 0-11
      const key = `${year}-${month}`

      const existingChanges = cellChanges.get(key) || []
      existingChanges.push(change)
      cellChanges.set(key, existingChanges)
    })

    // Find year range
    const dates = changes
      .map((c) => c.date || c.createdAt)
      .filter((d): d is Date => d !== null)
      .map((d) => new Date(d))

    if (dates.length === 0) return { years: [], changesByCell: cellChanges }

    const minYear = Math.min(...dates.map((d) => d.getFullYear()))
    const maxYear = Math.max(...dates.map((d) => d.getFullYear()))

    const yearList: number[] = []
    for (let y = minYear; y <= maxYear; y++) {
      yearList.push(y)
    }

    return { years: yearList, changesByCell: cellChanges }
  }, [changes])

  if (changes.length === 0 || years.length === 0) return null

  return (
    <div className="flex flex-col space-y-4">
      {/* Heatmap grid */}
      <div className="overflow-x-auto">
        <table className="border-collapse">
          <thead>
            <tr>
              <th className="w-10" />
              {years.map((year) => (
                <th key={year} className="px-1 py-1 text-xs font-medium text-muted-foreground text-center">{String(year).slice(-2)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MONTHS.map((monthName, monthIndex) => (
              <tr key={monthIndex}>
                <td className="pr-2 py-0.5 text-xs text-muted-foreground text-right">
                  {monthName}
                </td>
                {years.map((year) => {
                  const key = `${year}-${monthIndex}`
                  const cellChanges = changesByCell.get(key) || []
                  const hasData = cellChanges.length > 0

                  // Build tooltip
                  const tooltip = cellChanges.length > 0
                    ? cellChanges
                        .map((c) => c.eventTitle || c.description || 'Modifica')
                        .join('\n')
                    : undefined

                  return (
                    <td key={year} className="p-0.5">
                      <div
                        className={`w-5 h-5 rounded-sm transition-colors ${
                          hasData ? 'cursor-pointer hover:ring-2 hover:ring-primary/50' : ''
                        }`}
                        style={{ backgroundColor: getColor(cellChanges.length) }}
                        title={tooltip}
                      >
                        {cellChanges.length > 1 && (
                          <span className="flex items-center justify-center h-full text-[9px] font-medium text-white/80">
                            {cellChanges.length}
                          </span>
                        )}
                      </div>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
