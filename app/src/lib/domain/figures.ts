// Figures: one number with a unit about a Provision or an Initiative
// (GLOSSARY.md, "Figure"), as the pages read them.
//
// Dates are ISO 'YYYY-MM-DD' strings, which compare correctly as text.
// This file imports only types, so it can run under `node --test` as is.

import type { FigureStanding } from './government.ts'
import type { RecordSource } from './record-sources.ts'

export type Figure = {
  id: string
  label: string
  value: number
  unit: string
  standing: FigureStanding
  // As of (observed, always there) or due (intended)
  day: string | null
  position: number
  // The Document it was read in
  source: Pick<RecordSource, 'title' | 'url' | 'publisher'> | null
}

/** A record's key figures: the latest observed Figure of each label, by position, then label. */
export function keyFigures(figures: Figure[]): Figure[] {
  const latest = new Map<string, Figure>()
  for (const figure of figures) {
    if (figure.standing !== 'observed') continue
    const other = latest.get(figure.label)
    if (!other || figure.day! > other.day!) latest.set(figure.label, figure)
  }
  return [...latest.values()].sort((a, b) => a.position - b.position || a.label.localeCompare(b.label))
}
