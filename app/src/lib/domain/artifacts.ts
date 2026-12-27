// Artifacts: one table of data particular to a Provision or an Initiative
// (GLOSSARY.md, "Artifact"), as the pages read them. The rules a table keeps
// are checked when it is written (tooling/scripts/research/artifacts.mjs).
// This file imports only types, so it can run under `node --test` as is.

import type { RecordSource } from './record-sources.ts'

// How a table is best drawn; meaning on kno_artifacts.type.
export const ARTIFACT_TYPES = ['series', 'breakdown', 'table'] as const
export type ArtifactType = (typeof ARTIFACT_TYPES)[number]

export type ArtifactColumn = { key: string; label: string; unit?: string }
export type ArtifactValue = number | string | null
export type ArtifactContent = {
  // In display order
  columns: ArtifactColumn[]
  // Each with every column's key; null where no Document says
  rows: Record<string, ArtifactValue>[]
}

export type Artifact = {
  id: string
  title: string
  description: string | null
  type: ArtifactType
  content: ArtifactContent
  // ISO 'YYYY-MM-DD'
  asOf: string
  // How it was built from its sources
  note: string
  sources: Pick<RecordSource, 'id' | 'title' | 'url' | 'publisher'>[]
}

// The column of a series that holds the period of each row: a year (2024), a
// quarter (2024-Q1), a month (2024-01) or a day.
export const PERIOD = 'period'

/** The columns that hold numbers, in order: what a chart can draw. */
export function numberColumns({ columns, rows }: ArtifactContent): ArtifactColumn[] {
  return columns.filter(
    ({ key }) =>
      key !== PERIOD &&
      rows.some((row) => typeof row[key] === 'number') &&
      rows.every((row) => typeof row[key] !== 'string')
  )
}

/** Where a period starts, in years: 2024-Q3 is 2024.5. So a missing year leaves its room on a chart. */
export function periodStart(period: string): number {
  const [year, part, day] = period.split('-')
  const months = !part ? 0 : part.startsWith('Q') ? (Number(part.slice(1)) - 1) * 3 : Number(part) - 1
  return Number(year) + (months + (day ? (Number(day) - 1) / 31 : 0)) / 12
}
