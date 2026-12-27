// An Artifact, plain: its table, whatever its columns, with a small line for
// each measure of a series and bars for a breakdown, then the day it is as of
// and its sources. How it should look is a question for the lab.
//
// Also drawn to static HTML at the approval of a Pass of Enrichment
// (tooling/scripts/enrichment/artifact-sheet.mjs), where no app stylesheet is
// loaded: no hooks, relative imports, inline styles only, each colour a token
// of the app's with a value to fall back on.
import { numberColumns, periodStart, PERIOD } from '../../lib/domain/artifacts'
import type { Artifact, ArtifactColumn, ArtifactContent, ArtifactValue } from '../../lib/domain/artifacts'
import { sourceLabel } from '../../lib/domain/record-sources'

export interface ArtifactLabels {
  asOf: string // e.g. "Data as of", followed by the day
  sources: string
  note: string // e.g. "How it was built"
  untitled: string // a Document with neither title nor address
}

interface ArtifactViewProps {
  artifact: Artifact
  // For numbers and days, e.g. "it"
  locale: string
  labels: ArtifactLabels
}

const MUTED = 'hsl(var(--muted-foreground, 232 10% 45%))'
const BORDER = 'hsl(var(--border, 235 19% 89%))'
const MARK = 'hsl(var(--tag-blue, 217 55% 55%))'

const small = { fontSize: 12, color: MUTED } as const

export function ArtifactView({ artifact, locale, labels }: ArtifactViewProps) {
  const { title, description, type, content, asOf, note, sources } = artifact
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  return (
    <figure style={{ margin: 0 }}>
      <figcaption>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{title}</h3>
        {description && <p style={{ ...small, margin: '2px 0 0' }}>{description}</p>}
      </figcaption>
      {type === 'series' && content.rows.length > 1 && <Lines content={content} locale={locale} />}
      <Table content={content} bars={type === 'breakdown'} locale={locale} />
      <p style={{ ...small, margin: '8px 0 0' }}>
        {labels.asOf} {day.format(new Date(asOf))} · {labels.sources}:{' '}
        {sources.map((source, i) => {
          const name = [sourceLabel(source) ?? labels.untitled, source.publisher].filter(Boolean).join(', ')
          return (
            <span key={source.id}>
              {i > 0 && '; '}
              {source.url ? (
                <a href={source.url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>
                  {name}
                </a>
              ) : (
                name
              )}
            </span>
          )
        })}
      </p>
      <p style={{ ...small, margin: '2px 0 0' }}>
        {labels.note}: {note}
      </p>
    </figure>
  )
}

// A number as the reader writes it; one of four digits, which may be a year, stays whole.
const say = (value: ArtifactValue, locale: string) =>
  typeof value === 'number'
    ? new Intl.NumberFormat(locale, { maximumFractionDigits: 6, useGrouping: Math.abs(value) >= 10000 }).format(value)
    : (value ?? '–')

const heading = ({ label, unit }: ArtifactColumn) => (unit ? `${label} (${unit})` : label)

function Table({ content, bars, locale }: { content: ArtifactContent; bars: boolean; locale: string }) {
  const { columns, rows } = content
  const numbers = numberColumns(content)
  // A breakdown's bars measure its first column of numbers.
  const values = bars ? rows.map((row) => Number(row[numbers[0].key])) : []
  const longest = Math.max(...values)
  const barred = values.every((v) => v >= 0) && longest > 0 ? numbers[0]?.key : null
  const cell = { padding: '4px 16px 4px 0', borderBottom: `1px solid ${BORDER}`, verticalAlign: 'top' } as const
  return (
    <div style={{ overflow: 'auto', maxHeight: 420, marginTop: 12 }}>
      <table style={{ borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" style={{ ...cell, ...small, fontWeight: 500, textAlign: numbers.includes(column) ? 'right' : 'left' }}>
                {heading(column)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {columns.map((column) => (
                <td key={column.key} style={{ ...cell, ...(numbers.includes(column) && { textAlign: 'right', fontVariantNumeric: 'tabular-nums' }) }}>
                  {say(row[column.key], locale)}
                  {column.key === barred && (
                    <div aria-hidden style={{ width: 140, marginTop: 2 }}>
                      <div style={{ height: 6, borderRadius: '0 4px 4px 0', background: MARK, width: `${(Number(row[column.key]) / longest) * 100}%` }} />
                    </div>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// One small line per measure, each on its own scale from zero: measures of
// different units are never drawn against one axis.
function Lines({ content, locale }: { content: ArtifactContent; locale: string }) {
  const { rows } = content
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 24, marginTop: 12 }}>
      {numberColumns(content).map((column) => (
        <Line
          key={column.key}
          column={column}
          points={rows.map((row) => ({ period: String(row[PERIOD]), value: row[column.key] as number | null }))}
          locale={locale}
        />
      ))}
    </div>
  )
}

const WIDTH = 240
const HEIGHT = 80
const PAD = 6

function Line({ column, points, locale }: { column: ArtifactColumn; points: { period: string; value: number | null }[]; locale: string }) {
  const values = points.flatMap((p) => p.value ?? [])
  const [low, high] = [Math.min(0, ...values), Math.max(0, ...values)]
  const [first, last] = [periodStart(points[0].period), periodStart(points[points.length - 1].period)]
  const x = (period: string) => PAD + ((periodStart(period) - first) / (last - first)) * (WIDTH - 2 * PAD)
  const y = (value: number) => HEIGHT - PAD - ((value - low) / (high - low || 1)) * (HEIGHT - 2 * PAD)
  // A period with no value breaks the line.
  const path = points
    .map(({ period, value }, i) => value !== null && `${i > 0 && points[i - 1].value !== null ? 'L' : 'M'}${x(period)} ${y(value)}`)
    .filter(Boolean)
    .join(' ')
  return (
    <div style={{ maxWidth: 320 }}>
      <div style={small}>{heading(column)}</div>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={heading(column)} style={{ display: 'block', width: '100%', overflow: 'visible' }}>
        <line x1={PAD} x2={WIDTH - PAD} y1={y(0)} y2={y(0)} stroke={BORDER} />
        <path d={path} fill="none" stroke={MARK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map(
          ({ period, value }) =>
            value !== null && (
              <g key={period}>
                {points.length <= 24 && <circle cx={x(period)} cy={y(value)} r={3} fill={MARK} />}
                <circle cx={x(period)} cy={y(value)} r={9} fill="transparent">
                  <title>{`${period}: ${say(value, locale)}${column.unit ? ` ${column.unit}` : ''}`}</title>
                </circle>
              </g>
            )
        )}
      </svg>
      <div style={{ ...small, display: 'flex', justifyContent: 'space-between' }}>
        <span>{points[0].period}</span>
        <span>{points[points.length - 1].period}</span>
      </div>
    </div>
  )
}
