import type { InitiativeStatus } from '@/lib/domain/government'
import { cn } from '@/lib/cn'
import { KeyFigures } from '@/components/custom-ui/key-figures'
import type { Figure } from '@/lib/domain/figures'
import { getStorageUrl } from '@/lib/storage'

// What a card needs to know about an initiative. Labels arrive already
// translated, the verdict on its delivery included.
export interface InitiativeCardData {
  title: string
  avatarUrl?: string | null
  // Null when no Document read states it: nothing is shown in its place.
  status: InitiativeStatus | null
  statusLabel: string | null // e.g. "In progress"
  // Verdicts on its delivery, worded (verdictMarks)
  marks?: string[]
  // Its key figures, in the order shown: the row takes the first few
  figures?: Figure[]
}

const STATUS_DOT: Record<InitiativeStatus, string> = {
  announced: 'border border-dashed border-muted-foreground/60',
  planned: 'border border-muted-foreground/60',
  in_progress: 'bg-blue-500',
  delivered: 'bg-green-500',
  dropped: 'bg-muted-foreground/40',
}

// The status dot; with no status an empty space of the same size, so rows
// stay aligned and nothing is shown.
function StatusDot({ status, className }: { status: InitiativeStatus | null; className?: string }) {
  return (
    <span
      className={cn('w-2 h-2 rounded-full shrink-0', status && STATUS_DOT[status], className)}
    />
  )
}

// ── Row ──────────────────────────────────────────────────────────────
// For a list of initiatives: what it is and how it is going. Where the list
// is of those that target a provision, also what the initiative does to it
// and whose initiative it is.

interface InitiativeRowProps {
  initiative: InitiativeCardData & {
    tagline?: string | null
    effectLabel?: string // e.g. "Changes this provision"
    entityName?: string
    targetLabel?: string | null // e.g. "Promised for 31 Dec 2029"
  }
  className?: string
}

export function InitiativeRow({ initiative, className }: InitiativeRowProps) {
  const { marks = [] } = initiative
  const facts = [initiative.effectLabel, initiative.statusLabel, initiative.targetLabel]
    .filter(Boolean)
    .join(' · ')
  return (
    <div className={cn('flex items-start gap-2 py-2', className)}>
      <StatusDot status={initiative.status} className="mt-1.5" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-medium truncate">{initiative.title}</span>
          {initiative.entityName && (
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              {initiative.entityName}
            </span>
          )}
        </div>
        {initiative.tagline && (
          <p className="text-xs text-muted-foreground">{initiative.tagline}</p>
        )}
        <p className="text-xs text-muted-foreground mt-0.5">
          {facts}
          {facts && marks.length > 0 && ' · '}
          {marks.length > 0 && <span className="text-amber-600">{marks.join(', ')}</span>}
        </p>
        {/* The row is inside a link to the Initiative: its sources are named, not linked */}
        <KeyFigures figures={initiative.figures ?? []} compact linked={false} className="mt-1 sm:grid-cols-4" />
      </div>
    </div>
  )
}
