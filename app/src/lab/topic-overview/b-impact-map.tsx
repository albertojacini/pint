export const idea =
  'Every measure placed on a map by depth (x) and reach (y), bubble size = money involved, style = tense.'
import { cn } from '@/lib/cn'
import type { TopicMeasure, TopicOverviewProps } from './data'
import { TopicHeader } from './shared'

const W = 560
const H = 420
const PAD = { l: 44, r: 16, t: 16, b: 40 }

function radiusFor(budget: number | null | undefined, maxBudget: number) {
  if (!budget) return 7
  // Area ∝ budget, clamped so small budgets stay visible
  return Math.max(9, Math.sqrt(budget / maxBudget) * 46)
}

export function TopicImpactMap({ state, measures }: TopicOverviewProps) {
  const maxBudget = Math.max(1, ...measures.map((m) => m.budgetEur ?? 0))
  const sx = (v: number) => PAD.l + ((v - 0.5) / 5) * (W - PAD.l - PAD.r)
  const sy = (v: number) => H - PAD.b - ((v - 0.5) / 5) * (H - PAD.t - PAD.b)

  // Spread measures that share a grid cell around the cell centre
  const byCell = new Map<string, TopicMeasure[]>()
  for (const m of measures) {
    const k = `${m.depth}-${m.reach}`
    byCell.set(k, [...(byCell.get(k) ?? []), m])
  }
  const pos = new Map<string, { x: number; y: number }>()
  for (const group of byCell.values()) {
    group.forEach((m, i) => {
      const angle = (i / group.length) * Math.PI * 2 - Math.PI / 2
      const spread = group.length > 1 ? 22 : 0
      pos.set(m.id, { x: sx(m.depth) + Math.cos(angle) * spread, y: sy(m.reach) + Math.sin(angle) * spread })
    })
  }

  // Alternate labels above/below along each reach row to avoid collisions
  const labelAbove = new Set<string>()
  for (let r = 1; r <= 5; r++) {
    measures
      .filter((m) => m.reach === r)
      .sort((a, b) => pos.get(a.id)!.x - pos.get(b.id)!.x)
      .forEach((m, i) => i % 2 === 1 && labelAbove.add(m.id))
  }

  const sorted = [...measures].sort((a, b) => (b.budgetEur ?? 0) - (a.budgetEur ?? 0)) // big bubbles below

  return (
    <section className="rounded-xl border bg-background">
      <TopicHeader state={state} compact />
      <div className="px-4 py-4">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Mappa dell'impatto: ${state.topic}`}>
          {/* Quadrant tint: top-right = broad and deep */}
          <rect x={sx(3)} y={PAD.t} width={W - PAD.r - sx(3)} height={sy(3) - PAD.t} className="fill-muted/60" />
          <text x={W - PAD.r - 6} y={PAD.t + 14} textAnchor="end" className="fill-muted-foreground text-[10px]">
            ampie e profonde
          </text>
          <text x={PAD.l + 6} y={H - PAD.b - 6} className="fill-muted-foreground text-[10px]">
            mirate e marginali
          </text>
          {/* Grid */}
          {[1, 2, 3, 4, 5].map((v) => (
            <g key={v}>
              <line x1={sx(v)} x2={sx(v)} y1={PAD.t} y2={H - PAD.b} className="stroke-border" strokeDasharray="2 4" />
              <line x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} className="stroke-border" strokeDasharray="2 4" />
            </g>
          ))}
          <text x={(PAD.l + W - PAD.r) / 2} y={H - 8} textAnchor="middle" className="fill-muted-foreground text-[11px]">
            Profondità → quanto cambia la vita di chi è toccato
          </text>
          <text x={14} y={(PAD.t + H - PAD.b) / 2} textAnchor="middle" transform={`rotate(-90 14 ${(PAD.t + H - PAD.b) / 2})`} className="fill-muted-foreground text-[11px]">
            Portata → quante persone
          </text>
          {/* Bubbles */}
          {sorted.map((m) => {
            const p = pos.get(m.id)!
            const r = radiusFor(m.budgetEur, maxBudget)
            return (
              <a key={m.id} href={m.href ?? '#'}>
                <title>{`${m.title} — ${m.figure.value} ${m.figure.label}`}</title>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={r}
                  className={cn(
                    m.tense === 'active' && 'fill-tag-orange/70 stroke-tag-orange',
                    m.tense === 'planned' && 'fill-tag-orange/10 stroke-tag-orange',
                    m.tense === 'ended' && 'fill-muted-foreground/20 stroke-muted-foreground/60'
                  )}
                  strokeWidth={1.5}
                  strokeDasharray={m.tense === 'planned' ? '4 3' : undefined}
                />
              </a>
            )
          })}
          {/* Labels on top */}
          {sorted.map((m) => {
            const p = pos.get(m.id)!
            const r = radiusFor(m.budgetEur, maxBudget)
            return (
              <text
                key={m.id}
                x={p.x}
                y={labelAbove.has(m.id) ? p.y - r - 5 : p.y + r + 11}
                textAnchor="middle"
                className={cn('pointer-events-none text-[10px] font-medium', m.tense === 'ended' ? 'fill-muted-foreground' : 'fill-foreground')}
                style={{ paintOrder: 'stroke', stroke: 'hsl(var(--background))', strokeWidth: 3 }}
              >
                {m.shortTitle ?? m.title}
              </text>
            )
          })}
        </svg>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border border-tag-orange bg-tag-orange/70" /> in vigore</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border border-dashed border-tag-orange bg-tag-orange/10" /> in arrivo</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border border-muted-foreground/60 bg-muted-foreground/20" /> conclusa</span>
          <span>Dimensione = risorse impegnate (puntino = nessuna spesa diretta)</span>
        </div>
      </div>
    </section>
  )
}
