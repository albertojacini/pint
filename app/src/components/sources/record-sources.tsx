import { cn } from '@/lib/cn'
import { sourceLabel, type RecordSource } from '@/lib/domain/record-sources'

interface RecordSourcesLabels {
  empty: string // e.g. "No sources recorded yet"
  untitled: string // a Document with neither title nor address
  fetchedOn: string // e.g. "Fetched", followed by the date
}

interface RecordSourcesProps {
  // The Documents the Provision or Initiative was found in, already ordered.
  sources: RecordSource[]
  // For the fetch date, e.g. "it" -> "15 dic 2026"
  locale: string
  labels: RecordSourcesLabels
  className?: string
}

// Where a Provision or an Initiative comes from: one line per Document, its
// title or address (a link when there is an address), then its Publisher and
// the day it was fetched.
export function RecordSources({ sources, locale, labels, className }: RecordSourcesProps) {
  if (sources.length === 0) {
    return <p className={cn('text-sm text-muted-foreground', className)}>{labels.empty}</p>
  }

  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })

  return (
    <ul className={cn('divide-y divide-border/50', className)}>
      {sources.map((source) => {
        const label = sourceLabel(source) ?? labels.untitled
        const details = [
          source.publisher,
          source.fetchedOn &&
            `${labels.fetchedOn} ${date.format(new Date(`${source.fetchedOn}T00:00:00Z`))}`,
        ].filter(Boolean)
        return (
          <li key={source.id} className="py-2">
            {source.url ? (
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-primary hover:underline break-words"
              >
                {label}
              </a>
            ) : (
              <span className="text-sm break-words">{label}</span>
            )}
            {details.length > 0 && (
              <p className="text-xs text-muted-foreground">{details.join(' · ')}</p>
            )}
          </li>
        )
      })}
    </ul>
  )
}
