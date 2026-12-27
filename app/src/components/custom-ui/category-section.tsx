// An Entity's Provisions, or its Initiatives, on its overview: a subsection of
// its administration, the same for both.
// Every root Category and its sub-areas run inline like text, wrapping where
// the width ends, a short rule only where one root ends and the next begins, a
// faint dot between sub-areas. The short lists follow, each under its own
// title, side by side.
import type { CSSProperties, ReactNode } from 'react'
import { RuledSubsection } from '@/components/custom-ui/ruled-section'
import { SectionL3Title } from '@/components/custom-ui/typography'
import { Link } from '@/i18n/navigation'
import { palette, NEUTRAL } from '@/lib/icons/vocabulary.mjs'
import { cn } from '@/lib/utils'

export type CategorySectionProps = {
  title: string
  total: number
  /** At the end of the title's line: the link to all of them. */
  action?: ReactNode
  /** Above the Categories: what the section wants read first (figures, a diagram). */
  lead?: ReactNode
  /** Every root Category, in the tree's order, those with nothing too. */
  roots: Array<{
    key: string
    title: string
    total: number
    href: string
    /** After its name: how far Pint has looked there ("not yet covered"). */
    note?: string | null
    areas: Array<{ key: string; title: string; count: number; href: string }>
  }>
  /** Lists with nothing in them are left out by the caller. */
  lists: Array<{
    key: string
    title: string
    items: Array<{
      key: string
      title: string
      href: string
      /** The key of its root Category: the color of its dot. */
      root: string | null
      /** A bare number after the name, and on hover what it means. */
      value?: string
      hint?: string
    }>
  }>
}

/** A root Category's color, darkened on the light ground and lightened on the dark one so it stays legible. */
const TINT =
  'text-[color-mix(in_oklab,var(--root)_75%,black)] dark:text-[color-mix(in_oklab,var(--root)_50%,white)]'
const tint = (root: string | null) =>
  ({ '--root': (root && palette[root as keyof typeof palette]) || NEUTRAL }) as CSSProperties

/** "transport and infrastructure" → "Transport and infrastructure". */
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()

const n = (x: number) => x.toLocaleString('en')

/** The distance between two items, their separator sitting in its middle. */
const GAP = 20

/** hard: a root starts here. soft: the next sub-area or list item. none: the first one, after the name. */
type Mark = 'hard' | 'soft' | 'none'
type Item = { key: string; mark: Mark; content: ReactNode }

const MARK: Record<Mark, string> = {
  hard: 'h-3.5 w-px bg-muted-foreground',
  soft: 'h-0.5 w-0.5 rounded-full bg-muted-foreground',
  none: 'hidden',
}

/**
 * Items that wrap like words, a separator between two neighbours on a line
 * and never at either end of one: each item draws it in the gap on its left,
 * and the gap of a line's first item falls outside the clipped box.
 */
function Flow({ items }: { items: Item[] }) {
  return (
    <div className="overflow-hidden">
      <div className="flex flex-wrap" style={{ marginLeft: -GAP }}>
        {items.map((item) => (
          <span key={item.key} className="relative min-w-0" style={{ marginLeft: GAP }}>
            <span
              aria-hidden
              className={cn('absolute top-3 -translate-x-1/2 -translate-y-1/2', MARK[item.mark])}
              style={{ left: -GAP / 2 }}
            />
            {item.content}
          </span>
        ))}
      </div>
    </div>
  )
}

const Count = ({ children, hint }: { children: ReactNode; hint?: string }) => (
  <span title={hint} className="ml-[0.6ch] font-normal tabular-nums text-muted-foreground">
    {children}
  </span>
)

function A({
  href,
  children,
  className,
  style,
}: {
  href: string
  children: ReactNode
  className?: string
  style?: CSSProperties
}) {
  return (
    <Link href={href} className={cn('rounded hover:bg-accent', className)} style={style}>
      {children}
    </Link>
  )
}

export function CategorySection({ title, total, action, lead, roots, lists }: CategorySectionProps) {
  const categories: Item[] = roots.flatMap((root) => [
    {
      key: root.key,
      mark: 'hard' as const,
      content: (
        <>
          {root.total ? (
            <>
              <A href={root.href} className={cn('font-semibold', TINT)} style={tint(root.key)}>
                {sentence(root.title)}
              </A>
              <Count>{n(root.total)}</Count>
            </>
          ) : (
            <span className="text-muted-foreground/60">{sentence(root.title)}</span>
          )}
          {root.note && <span className="ml-[0.6ch] text-xs italic text-muted-foreground">{root.note}</span>}
        </>
      ),
    },
    ...root.areas.map((area, i) => ({
      key: area.key,
      mark: (i === 0 ? 'none' : 'soft') as Mark,
      content: (
        <>
          <A href={area.href}>{area.title}</A>
          <Count>{n(area.count)}</Count>
        </>
      ),
    })),
  ])

  return (
    <RuledSubsection title={<>{title}<Count>{n(total)}</Count></>} action={action}>
      {lead && <div className="mb-7">{lead}</div>}
      <div className="space-y-5 text-sm leading-6 text-foreground/80">
        <Flow items={categories} />
        {lists.length > 0 && (
          <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
            {lists.map((list) => (
              <div key={list.key} className="min-w-0">
                <SectionL3Title>{list.title}</SectionL3Title>
                <Flow
                  items={list.items.map((item) => ({
                    key: item.key,
                    mark: 'soft',
                    content: (
                      <>
                        <span
                          aria-hidden
                          className={cn('mr-[0.8ch] inline-block h-2 w-2 rounded-full bg-current', TINT)}
                          style={tint(item.root)}
                        />
                        <A href={item.href}>{item.title}</A>
                        {item.value && <Count hint={item.hint}>{item.value}</Count>}
                      </>
                    ),
                  }))}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </RuledSubsection>
  )
}
