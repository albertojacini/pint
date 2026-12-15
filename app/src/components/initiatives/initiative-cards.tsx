import type { InitiativeStatus } from '@/lib/domain/government'
import { cn } from '@/lib/cn'
import { getStorageUrl } from '@/lib/storage'

// What a card needs to know about an initiative. Labels arrive already
// translated; the verdict arrives already computed (see getDeliveryVerdict).
export interface InitiativeCardData {
  title: string
  avatarUrl?: string | null
  status: InitiativeStatus
  statusLabel: string // e.g. "In progress"
  // Shown only when true, with the labels below
  late?: boolean
  overBudget?: boolean
}

interface VerdictLabels {
  late: string // e.g. "late"
  overBudget: string // e.g. "over budget"
}

const STATUS_DOT: Record<InitiativeCardData['status'], string> = {
  announced: 'border border-dashed border-muted-foreground/60',
  planned: 'border border-muted-foreground/60',
  in_progress: 'bg-blue-500',
  delivered: 'bg-green-500',
  dropped: 'bg-muted-foreground/40',
}

function Verdict({ initiative, labels }: { initiative: InitiativeCardData; labels: VerdictLabels }) {
  const marks = [initiative.late && labels.late, initiative.overBudget && labels.overBudget].filter(
    Boolean
  )
  if (marks.length === 0) return null
  return <span className="text-amber-600">{marks.join(', ')}</span>
}

// ── Extra Small ──────────────────────────────────────────────────────
// One line: status dot, avatar, title, then status and verdict in words.
// Sits next to ProvisionCardExtraSmall in mixed lists; the status wording is
// what tells an initiative from a provision of the same name.

interface InitiativeCardExtraSmallProps {
  initiative: InitiativeCardData
  labels: VerdictLabels
  className?: string
}

export function InitiativeCardExtraSmall({
  initiative,
  labels,
  className,
}: InitiativeCardExtraSmallProps) {
  const mediaUrl = getStorageUrl('avatars', initiative.avatarUrl ?? null)

  return (
    <div className={cn('flex items-center gap-1.5 py-0.5', className)}>
      <span className={cn('w-2 h-2 rounded-full shrink-0', STATUS_DOT[initiative.status])} />
      {mediaUrl ? (
        <img src={mediaUrl} alt="" className="w-4 h-4 rounded object-cover shrink-0" />
      ) : (
        <div className="w-4 h-4 rounded bg-muted shrink-0" />
      )}
      <span className="text-xs truncate">{initiative.title}</span>
      <span className="text-xs text-muted-foreground whitespace-nowrap ml-auto">
        {initiative.statusLabel}
        {(initiative.late || initiative.overBudget) && ' · '}
        <Verdict initiative={initiative} labels={labels} />
      </span>
    </div>
  )
}

// ── Row ──────────────────────────────────────────────────────────────
// For the list of initiatives that target a provision: says what the
// initiative does to it, whose initiative it is, and how it is going.

interface InitiativeRowProps {
  initiative: InitiativeCardData & {
    tagline?: string | null
    effectLabel: string // e.g. "Changes this provision"
    entityName: string
    targetLabel?: string | null // e.g. "Promised for 31 Dec 2029"
  }
  labels: VerdictLabels
  className?: string
}

export function InitiativeRow({ initiative, labels, className }: InitiativeRowProps) {
  return (
    <div className={cn('flex items-start gap-2 py-2', className)}>
      <span
        className={cn('w-2 h-2 rounded-full shrink-0 mt-1.5', STATUS_DOT[initiative.status])}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-medium truncate">{initiative.title}</span>
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {initiative.entityName}
          </span>
        </div>
        {initiative.tagline && (
          <p className="text-xs text-muted-foreground">{initiative.tagline}</p>
        )}
        <p className="text-xs text-muted-foreground mt-0.5">
          {[initiative.effectLabel, initiative.statusLabel, initiative.targetLabel]
            .filter(Boolean)
            .join(' · ')}
          {(initiative.late || initiative.overBudget) && ' · '}
          <Verdict initiative={initiative} labels={labels} />
        </p>
      </div>
    </div>
  )
}
