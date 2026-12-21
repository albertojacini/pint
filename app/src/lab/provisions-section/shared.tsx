// What the variants share: one visual language for the whole section, a name
// followed by a quiet number, and the small labels above each block.
import { Fragment, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { palette, NEUTRAL } from '@/lib/icons/vocabulary.mjs'
import type { Area, Item, Section } from './data'

export const colorOf = (root: string) => palette[root as keyof typeof palette] ?? NEUTRAL

/** The quiet number after a name. Its meaning, when it has one, shows on hover. */
export function Num({ children, hint, className }: { children: ReactNode; hint?: string; className?: string }) {
  return (
    <span title={hint} className={cn('text-xs tabular-nums text-muted-foreground', className)}>
      {children}
    </span>
  )
}

/** The dot before a list item, in its root Category's color. */
export function Dot({ root }: { root: string }) {
  return <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full align-middle" style={{ background: colorOf(root) }} />
}

export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h3 className={cn('text-[11px] font-semibold uppercase tracking-wider text-muted-foreground', className)}>{children}</h3>
  )
}

export function SectionHeading({ section }: { section: Section }) {
  return (
    <header className="mb-3 flex items-baseline gap-2">
      <h2 className="text-lg font-semibold">Provisions</h2>
      <Num>{section.total.toLocaleString('en')}</Num>
    </header>
  )
}

/** A link in the look of the section: plain text, underlined on hover. */
export function Name({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <a href="#" className={cn('hover:underline', className)}>
      {children}
    </a>
  )
}

/**
 * Sub-areas as running text: a line may break between two of them, never
 * inside one, and never before the dot that follows it. `lead` (a root's name
 * and total) stays on the line of the first sub-area, except on a phone.
 */
export function AreaRun({ areas, lead }: { areas: Area[]; lead?: ReactNode }) {
  if (areas.length === 0) return <>{lead} </>
  return (
    <>
      {areas.map((area, i) => (
        <Fragment key={area.key}>
          <span className={i === 0 && lead ? 'sm:whitespace-nowrap' : 'whitespace-nowrap'}>
            {i === 0 && lead}
            {i === 0 && lead && ' '}
            <span className="whitespace-nowrap">
              <Name>{area.title}</Name> <Num>{area.count.toLocaleString('en')}</Num>
              {i < areas.length - 1 && <span className="pl-1.5 pr-0.5 text-muted-foreground/50">·</span>}
            </span>
          </span>{' '}
        </Fragment>
      ))}
    </>
  )
}

export const more = (n: number) => `+${n.toLocaleString('en')}`
export type { Item }
