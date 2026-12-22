// Helpers shared by more than one topic overview variant.
import { cn } from '@/lib/cn'
import type { Tense, TopicMeasure, TopicState } from './data'

/** Impact = reach × depth (1–25). */
export const impact = (m: TopicMeasure) => m.reach * m.depth

/** The topic, its one-line state and the background (A, B). */
export function TopicHeader({ state, compact = false }: { state: TopicState; compact?: boolean }) {
  return (
    <div className={cn('space-y-2', compact ? 'px-4 pt-4' : 'px-6 pt-6')}>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {state.topic} a {state.entity}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className={cn('font-semibold tracking-tight', compact ? 'text-lg' : 'text-2xl')}>{state.headline}</span>
        <span
          className={cn(
            'text-sm font-medium',
            state.takeawayTone === 'negative' && 'text-negative',
            state.takeawayTone === 'positive' && 'text-positive'
          )}
        >
          {state.takeaway}
        </span>
      </div>
      <div className="text-xs text-muted-foreground">{state.headlineContext}</div>
      {state.background.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
          <span className="text-muted-foreground">Sullo sfondo:</span>
          {state.background.map((b) => (
            <span
              key={b.label}
              className={cn('rounded-full border px-2 py-0.5', b.tone === 'negative' ? 'border-negative/40 text-negative' : 'text-foreground')}
            >
              {b.label}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

/** The topic and its state on one line (C, D). */
export function TopicLine({ state }: { state: TopicState }) {
  return (
    <div className="space-y-1">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {state.topic} a {state.entity}
      </div>
      <p className="text-sm">
        <span className="font-semibold">{state.headline}</span>{' '}
        <span className={cn(state.takeawayTone === 'negative' && 'text-negative', state.takeawayTone === 'positive' && 'text-positive')}>
          — {state.takeaway.toLowerCase()}
        </span>
      </p>
    </div>
  )
}

export type Tier = 'high' | 'medium' | 'low'

export function tierFor(m: TopicMeasure): Tier {
  const score = impact(m)
  if (score >= 12) return 'high'
  if (score >= 8) return 'medium'
  return 'low'
}

export const TENSE_LABEL: Record<Tense, string> = {
  active: 'In vigore',
  planned: 'In arrivo',
  ended: 'Conclusa',
}

export function formatEur(v: number | null | undefined) {
  if (!v) return 'Nessuna spesa diretta'
  if (v >= 1e9) return `~${(v / 1e9).toLocaleString('it-IT', { maximumFractionDigits: 1 })} mld €`
  if (v >= 1e6) return `${(v / 1e6).toLocaleString('it-IT', { maximumFractionDigits: 1 })} mln €`
  return `${v.toLocaleString('it-IT')} €`
}

export const VERDICT_DOT: Record<TopicMeasure['verdict']['tone'], string> = {
  positive: 'bg-positive',
  mixed: 'bg-warning',
  negative: 'bg-negative',
  unknown: 'border border-current opacity-60',
}
