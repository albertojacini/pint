import { Link } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import { FigureAmount, FigureNote } from '@/components/custom-ui/key-figures'
import { cn } from '@/lib/cn'
import type { Extent } from '@/lib/domain/initiative-delivery'
import type { Figure } from '@/lib/domain/figures'

// What the Initiative page says about an Initiative under its title, what it
// promised in extent and delivered, and the Provisions it targets. The facts and
// the targets' labels arrive already translated.

interface InitiativeFactsProps {
  // In order, each already worded: status first and only when known (nothing
  // stands in for a missing one), who launched it, when it started, when it
  // ended or is due.
  facts: string[]
  // Verdicts on its delivery ("late", "over budget"), shown apart.
  marks: string[]
  className?: string
}

// One line of facts, then the marks in amber. Nothing when there is neither.
export function InitiativeFacts({ facts, marks, className }: InitiativeFactsProps) {
  if (facts.length === 0 && marks.length === 0) return null
  return (
    <p className={cn('text-sm text-muted-foreground', className)}>
      {facts.join(' · ')}
      {facts.length > 0 && marks.length > 0 && ' · '}
      {marks.length > 0 && <span className="text-amber-600">{marks.join(', ')}</span>}
    </p>
  )
}

export interface InitiativeTarget {
  id: string
  title: string
  href: string // the Provision's page
  effect: string // what the Initiative does to it, worded: "creates", "changes", "ends"
}

interface InitiativeTargetsProps {
  // The Provisions the Initiative creates, changes or ends; they can belong to another Entity.
  targets: InitiativeTarget[]
  className?: string
}

// One line per Provision targeted: its title, linked, then the effect.
export function InitiativeTargets({ targets, className }: InitiativeTargetsProps) {
  return (
    <ul className={cn('divide-y divide-border/50', className)}>
      {targets.map((target) => (
        <li key={target.id} className="py-2 flex items-baseline gap-2">
          <Link href={target.href} className="text-sm text-primary hover:underline">
            {target.title}
          </Link>
          <span className="text-xs text-muted-foreground">{target.effect}</span>
        </li>
      ))}
    </ul>
  )
}

// What an Initiative promised in extent next to what it delivered: one line
// per label, a later promise between the two when there is one. One told by a
// Change has no note: the timeline says when it moved.
export function InitiativeExtents({ extents, className }: { extents: Extent<Figure>[]; className?: string }) {
  const t = useTranslations('initiatives')
  return (
    <ul className={cn('divide-y divide-border/50', className)}>
      {extents.map(({ label, promised, revised, delivered }) => (
        <li key={label} className="py-2">
          <div className="text-xs text-muted-foreground">{label}</div>
          <div className="grid gap-x-4 gap-y-2 sm:grid-cols-3">
            {[
              { title: t('extentPromised'), value: promised.value, figure: promised },
              { title: t('extentRevised'), value: revised?.value, figure: revised?.figure },
              { title: t('extentDelivered'), value: delivered?.value, figure: delivered },
            ].map(
              ({ title, value, figure }) =>
                value !== undefined && (
                  <div key={title} className="min-w-0">
                    <div className="text-sm">
                      <span className="font-semibold">
                        <FigureAmount figure={{ value, unit: promised.unit }} />
                      </span>{' '}
                      {title}
                    </div>
                    {figure && <FigureNote figure={figure} />}
                  </div>
                )
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}
