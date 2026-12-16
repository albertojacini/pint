export const idea =
  "Problem → response: the topic's state in one line, then measures in three tense slots (in vigore, in arrivo, concluse), each led by its highest-impact measure."
import { cn } from '@/lib/cn'
import type { Confidence, Tense, TopicMeasure, TopicOverviewProps } from './data'
import { impact, TopicHeader } from './shared'

const TENSES: Array<{ id: Tense; label: string; empty: string }> = [
  { id: 'active', label: 'In vigore', empty: 'Nessuna misura attiva' },
  { id: 'planned', label: 'In arrivo', empty: 'Nessuna misura annunciata' },
  { id: 'ended', label: 'Concluse', empty: 'Nessuna misura conclusa' },
]

const TONE_CLASS: Record<TopicMeasure['verdict']['tone'], string> = {
  positive: 'bg-positive/15 text-positive',
  mixed: 'bg-warning/15 text-warning',
  negative: 'bg-negative/15 text-negative',
  unknown: 'bg-muted text-muted-foreground',
}

const CONFIDENCE_LABEL: Record<Confidence, string> = {
  high: 'confidenza alta',
  medium: 'confidenza media',
  low: 'confidenza bassa',
  none: 'nessun dato',
}

// ============================================================================
// Shared bits
// ============================================================================

function Dots({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex items-center gap-1.5" title={`${label}: ${value}/5`}>
      <div className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={cn('h-1.5 w-1.5 rounded-full', i <= value ? 'bg-foreground' : 'bg-border')} />
        ))}
      </div>
      <span className="text-[10px] text-muted-foreground">{label}</span>
    </div>
  )
}

function Verdict({ verdict }: { verdict: TopicMeasure['verdict'] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
      <span className={cn('rounded px-1.5 py-0.5 font-medium', TONE_CLASS[verdict.tone])}>{verdict.label}</span>
      {verdict.tone !== 'unknown' && <span className="text-muted-foreground">{CONFIDENCE_LABEL[verdict.confidence]}</span>}
    </div>
  )
}
function HeroCard({ m }: { m: TopicMeasure }) {
  return (
    <a
      href={m.href ?? '#'}
      className={cn(
        'group block rounded-lg border bg-card p-4 transition-shadow hover:shadow-md',
        m.tense === 'planned' && 'border-dashed',
        m.tense === 'ended' && 'bg-muted/40'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold leading-snug group-hover:underline">{m.title}</h3>
        <span className="shrink-0 text-[11px] text-muted-foreground">{m.period}</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{m.oneLiner}</p>
      <div className="mt-3">
        <div className={cn('text-3xl font-semibold tracking-tight', m.tense === 'ended' && 'text-muted-foreground')}>{m.figure.value}</div>
        <div className="text-xs text-muted-foreground">{m.figure.label}</div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        <Dots value={m.reach} label="portata" />
        <Dots value={m.depth} label="profondità" />
      </div>
      <div className="mt-3 border-t pt-2">
        <Verdict verdict={m.verdict} />
      </div>
    </a>
  )
}

function CompactRow({ m }: { m: TopicMeasure }) {
  return (
    <a href={m.href ?? '#'} className="group flex items-center gap-3 rounded-md px-2 py-2 hover:bg-muted/60">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium group-hover:underline">{m.title}</div>
        <div className="truncate text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{m.figure.value}</span> {m.figure.label}
        </div>
      </div>
      <span
        className={cn('h-2 w-2 shrink-0 rounded-full', {
          'bg-positive': m.verdict.tone === 'positive',
          'bg-warning': m.verdict.tone === 'mixed',
          'bg-negative': m.verdict.tone === 'negative',
          'border border-muted-foreground': m.verdict.tone === 'unknown',
        })}
        title={m.verdict.label}
      />
    </a>
  )
}

export function TopicFrontPage({ state, measures, totalMeasures }: TopicOverviewProps) {
  return (
    <section className="rounded-xl border bg-background">
      <TopicHeader state={state} />
      <div className="grid gap-6 px-6 py-6 md:grid-cols-3">
        {TENSES.map((t) => {
          const items = measures.filter((m) => m.tense === t.id).sort((a, b) => impact(b) - impact(a))
          const [hero, ...rest] = items
          return (
            <div key={t.id} className="space-y-2">
              <div className="flex items-baseline justify-between">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t.label}</h2>
                {items.length > 0 && <span className="text-[11px] text-muted-foreground">{items.length}</span>}
              </div>
              {hero ? <HeroCard m={hero} /> : <div className="rounded-lg border border-dashed p-4 text-xs text-muted-foreground">{t.empty}</div>}
              {rest.slice(0, 2).map((m) => (
                <CompactRow key={m.id} m={m} />
              ))}
            </div>
          )
        })}
      </div>
      <div className="flex items-center justify-between border-t px-6 py-3 text-sm">
        <a href="#" className="font-medium hover:underline">
          Tutte le {totalMeasures ?? measures.length} misure →
        </a>
        <span className="text-xs text-muted-foreground">Ordinate per impatto = portata × profondità</span>
      </div>
    </section>
  )
}
