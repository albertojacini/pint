export const idea =
  'One sequence of uniform cards ranked by relevance, tinted on a single-hue ramp so colour never reads as a verdict.'
import { CalendarClock, Users, Coins, Gauge } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { TopicMeasure, TopicOverviewProps } from './data'
import { formatEur, impact, TENSE_LABEL, tierFor, TopicLine, VERDICT_DOT, type Tier } from './shared'

// ============================================================================
// Simplified: one sequence of uniform cards, colour = relevance
// ----------------------------------------------------------------------------
// Every card has the same anatomy: title, one sentence, four indicators in a
// fixed order (stato, per chi, risorse, efficacia). Cards are sorted by
// relevance (reach × depth) and tinted on a single-hue ramp so colour never
// reads as a verdict. Status is an indicator, not a column.
// ============================================================================

const TIER_CARD: Record<Tier, string> = {
  high: 'bg-tag-orange text-white border-transparent',
  medium: 'bg-tag-orange/15 border-tag-orange/30',
  low: 'bg-card',
}

const TIER_MUTED: Record<Tier, string> = {
  high: 'text-white/80',
  medium: 'text-foreground/70',
  low: 'text-muted-foreground',
}
function Indicator({ icon: Icon, children, muted }: { icon: typeof Users; children: React.ReactNode; muted: string }) {
  return (
    <li className="flex items-center gap-2 text-xs">
      <Icon className={cn('h-3.5 w-3.5 shrink-0', muted)} />
      <span className="truncate">{children}</span>
    </li>
  )
}

function SimpleCard({ m }: { m: TopicMeasure }) {
  const tier = tierFor(m)
  const muted = TIER_MUTED[tier]
  return (
    <a
      href={m.href ?? '#'}
      className={cn(
        'group flex flex-col rounded-xl border p-5 transition-transform hover:-translate-y-0.5 hover:shadow-md',
        TIER_CARD[tier],
        m.tense === 'ended' && 'opacity-80'
      )}
    >
      <h3 className="text-base font-semibold leading-snug group-hover:underline">{m.title}</h3>
      <p className={cn('mt-1.5 text-sm leading-relaxed', muted)}>{m.explanation ?? m.oneLiner}</p>
      <ul className={cn('mt-4 space-y-1.5 border-t pt-3', tier === 'high' ? 'border-white/25' : 'border-foreground/10')}>
        <Indicator icon={CalendarClock} muted={muted}>
          <span className="font-medium">{TENSE_LABEL[m.tense]}</span> <span className={muted}>· {m.period}</span>
        </Indicator>
        <Indicator icon={Users} muted={muted}>{m.forWhom ?? '—'}</Indicator>
        <Indicator icon={Coins} muted={muted}>{formatEur(m.budgetEur)}</Indicator>
        <Indicator icon={Gauge} muted={muted}>
          <span className="inline-flex items-center gap-1.5">
            <span className={cn('h-2 w-2 rounded-full', VERDICT_DOT[m.verdict.tone])} />
            {m.verdict.label}
          </span>
        </Indicator>
      </ul>
    </a>
  )
}

export function TopicCards({ state, measures, totalMeasures, limit = 6 }: TopicOverviewProps & { limit?: number }) {
  const sorted = [...measures].sort((a, b) => impact(b) - impact(a)).slice(0, limit)
  return (
    <section className="space-y-5">
      <TopicLine state={state} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((m) => (
          <SimpleCard key={m.id} m={m} />
        ))}
      </div>
      <div className="flex items-center justify-between text-sm">
        <a href="#" className="font-medium hover:underline">
          Tutte le {totalMeasures ?? measures.length} misure →
        </a>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          Rilevanza
          <span className="h-3 w-5 rounded-sm bg-tag-orange" />
          <span className="h-3 w-5 rounded-sm bg-tag-orange/15 border border-tag-orange/30" />
          <span className="h-3 w-5 rounded-sm border bg-card" />
        </span>
      </div>
    </section>
  )
}
