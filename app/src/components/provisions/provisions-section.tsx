// The Provisions section of an Entity's overview, dense and technical: a dark
// console panel in one monospace face. Every root Category and its sub-areas
// run inline like text, wrapping where the width ends, a short rule only where
// one root ends and the next begins, a faint dot between sub-areas. Short
// lists follow the same way. Chosen in the lab as variant K of "Provisions
// section".
import type { CSSProperties, ReactNode } from 'react'
import { Link } from '@/i18n/navigation'
import { palette, NEUTRAL } from '@/lib/icons/vocabulary.mjs'

export type ProvisionsSectionProps = {
  title: string
  total: number
  /** Every root Category, in the tree's order, those with nothing too. */
  roots: Array<{
    key: string
    title: string
    total: number
    href: string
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
      /** The key of its root Category: the color of its square. */
      root: string | null
      /** A bare number after the name, and on hover what it means. */
      value?: string
      hint?: string
    }>
  }>
}

const MONO = '"Geist Mono", "JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace'

const THEME = {
  panel: '#131313',
  line: '#272727',
  strong: '#f1f1f1',
  text: '#c6c6c6',
  dim: '#777777',
  faint: '#404040',
}

/** A root Category's color, lightened so it stays legible on the dark panel. */
const tint = (root: string | null) =>
  `color-mix(in oklab, ${(root && palette[root as keyof typeof palette]) || NEUTRAL} 50%, white)`

/** "transport and infrastructure" → "Transport and infrastructure". */
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()

const n = (x: number) => x.toLocaleString('en')

/** The distance between two items, their separator sitting in its middle. */
const GAP = 20

/** hard: a root (or list) starts here. soft: the next sub-area. none: the first one, after the name. */
type Mark = 'hard' | 'soft' | 'none'
type Item = { key: string; mark: Mark; content: ReactNode }

const MARK: Record<Mark, CSSProperties> = {
  hard: { left: -GAP / 2, width: 1, height: 14, background: THEME.dim },
  soft: { left: -GAP / 2, width: 2, height: 2, borderRadius: 1, background: THEME.faint },
  none: { display: 'none' },
}

/**
 * Items that wrap like words, a separator between two neighbours on a line
 * and never at either end of one: each item draws it in the gap on its left,
 * and the gap of a line's first item falls outside the clipped box.
 */
function Flow({ items }: { items: Item[] }) {
  return (
    // The padding sits outside the clipped box, so a line's leading gap is cut away with its mark.
    <div className="px-3 py-1.5">
      <div className="overflow-hidden">
        <div className="flex flex-wrap items-center" style={{ marginLeft: -GAP }}>
          {items.map((item) => (
            <span
              key={item.key}
              className="relative flex h-[26px] items-center whitespace-nowrap"
              style={{ marginLeft: GAP }}
            >
              <span
                aria-hidden
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                style={MARK[item.mark]}
              />
              {item.content}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

const Count = ({ children, hint }: { children: ReactNode; hint?: string }) => (
  <span title={hint} className="ml-[0.6ch] tabular-nums" style={{ color: THEME.dim }}>
    {children}
  </span>
)

function A({
  href,
  children,
  style,
}: {
  href: string
  children: ReactNode
  style?: CSSProperties
}) {
  return (
    <Link href={href} className="hover:underline" style={style}>
      {children}
    </Link>
  )
}

export function ProvisionsSection({ title, total, roots, lists }: ProvisionsSectionProps) {
  const categories: Item[] = roots.flatMap((root) => [
    {
      key: root.key,
      mark: 'hard' as const,
      content: root.total ? (
        <>
          <A href={root.href} style={{ color: tint(root.key), fontWeight: 600 }}>
            {sentence(root.title)}
          </A>
          <Count>{n(root.total)}</Count>
        </>
      ) : (
        <span style={{ color: THEME.faint }}>{sentence(root.title)}</span>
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

  const listItems: Item[] = lists.flatMap((list) => [
    {
      key: list.key,
      mark: 'hard' as const,
      content: (
        <span className="font-semibold" style={{ color: THEME.strong }}>
          {list.title}
        </span>
      ),
    },
    ...list.items.map((item, i) => ({
      key: `${list.key}-${item.key}`,
      mark: (i === 0 ? 'none' : 'soft') as Mark,
      content: (
        <>
          <span className="mr-[0.6ch]" style={{ color: tint(item.root) }}>
            ▪
          </span>
          <A href={item.href}>{item.title}</A>
          {item.value && <Count hint={item.hint}>{item.value}</Count>}
        </>
      ),
    })),
  ])

  return (
    <div
      className="overflow-hidden rounded-lg text-[12.5px]"
      style={{
        fontFamily: MONO,
        fontFeatureSettings: '"zero" 1',
        color: THEME.text,
        border: `1px solid ${THEME.line}`,
        background: THEME.panel,
      }}
    >
      <div
        className="flex h-10 items-center px-3 text-[13px]"
        style={{ borderBottom: `1px solid ${THEME.line}` }}
      >
        <span className="font-medium" style={{ color: THEME.strong }}>
          {title}
        </span>
        <Count>{n(total)}</Count>
      </div>
      <Flow items={categories} />
      {listItems.length > 0 && (
        <div style={{ borderTop: `1px solid ${THEME.line}` }}>
          <Flow items={listItems} />
        </div>
      )}
    </div>
  )
}
