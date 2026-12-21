// What K and L share: the section as inline groups, every root Category and
// its sub-areas flowing like text, then the lists the same way. They differ in
// how much structure is drawn.
import type { CSSProperties, ReactNode } from 'react'
import type { Section } from './data'
import { A, Bleed, dark, n, tint, type Theme } from './techy'

/** The distance between two items, the separator sitting in its middle. */
const GAP = 20

/** The height of a line; in the ruled version a hairline closes each one. */
const ROW = 28

const marks = (theme: Theme): Record<Item['mark'], CSSProperties> => ({
  hard: { left: -GAP / 2, width: 1, height: 14, background: theme.dim },
  soft: { left: -GAP / 2, width: 2, height: 2, borderRadius: 1, background: theme.faint },
  none: { display: 'none' },
})

/** Ruled: the hard mark runs the full height of the line, meeting the rules above and below. */
const ruledHard = (theme: Theme): CSSProperties => ({
  left: -GAP / 2,
  top: 0,
  width: 1,
  height: ROW - 1,
  background: theme.line,
  transform: 'translateX(-50%)',
})

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()

/** hard: a root (or list) starts here. soft: the next sub-area. none: the first one, after the name. */
type Item = { key: string; mark: 'hard' | 'soft' | 'none'; content: ReactNode }

/**
 * Items that wrap like words, a separator between two neighbours on a line and
 * never at either end of one: each item draws it in the gap on its left, and
 * the gap of a line's first item falls outside the clipped box.
 */
function Flow({ items, ruled, theme }: { items: Item[]; ruled: boolean; theme: Theme }) {
  return (
    // The padding sits outside the clipped box, so a line's leading gap is cut away with its mark.
    <div
      className={ruled ? 'px-3' : 'px-3 py-1.5'}
      style={
        ruled
          ? {
              background: `repeating-linear-gradient(to bottom, transparent 0 ${ROW - 1}px, ${theme.line} ${ROW - 1}px ${ROW}px)`,
            }
          : undefined
      }
    >
      <div className="overflow-hidden">
        <div className="flex flex-wrap items-center" style={{ marginLeft: -GAP }}>
          {items.map((item) => (
            <span
              key={item.key}
              className="relative flex items-center whitespace-nowrap"
              style={{ marginLeft: GAP, height: ruled ? ROW : 26, paddingBottom: ruled ? 1 : 0 }}
            >
              <span
                aria-hidden
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                style={ruled && item.mark === 'hard' ? ruledHard(theme) : marks(theme)[item.mark]}
              />
              {item.content}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

const Count = ({ children, hint, theme }: { children: ReactNode; hint?: string; theme: Theme }) => (
  <span title={hint} className="ml-[0.6ch] tabular-nums" style={{ color: theme.dim }}>
    {children}
  </span>
)

/**
 * The section as inline groups: roots and their sub-areas, then the lists,
 * each flowing like text. Plain: a short rule between two roots. Ruled: full
 * hairlines between lines and between roots, as in a table.
 */
export function InlineGroups({
  section,
  ruled = false,
  theme = dark,
}: {
  section: Section
  ruled?: boolean
  theme?: Theme
}) {
  const categories: Item[] = section.roots.flatMap((root) => {
    const name = (
      <>
        <A
          style={{
            color: root.total ? tint(root.key, theme) : theme.faint,
            fontWeight: root.total ? 600 : 400,
          }}
        >
          {sentence(root.title)}
        </A>
        {root.total > 0 && <Count theme={theme}>{n(root.total)}</Count>}
      </>
    )
    const area = (i: number) => (
      <>
        <A>{root.areas[i].title}</A>
        <Count theme={theme}>{n(root.areas[i].count)}</Count>
      </>
    )
    return [
      { key: root.key, mark: 'hard' as const, content: name },
      ...root.areas.map((a, i) => ({
        key: a.key,
        mark: i === 0 ? ('none' as const) : ('soft' as const),
        content: area(i),
      })),
    ]
  })

  const lists: Item[] = section.lists.flatMap((list) => {
    const name = (
      <>
        <span className="font-semibold" style={{ color: theme.strong }}>
          {list.title}
        </span>
        {list.more > 0 && <Count theme={theme}>+{n(list.more)}</Count>}
      </>
    )
    const item = (i: number) => {
      const it = list.items[i]
      return (
        <>
          <span className="mr-[0.6ch]" style={{ color: tint(it.root, theme) }}>
            ▪
          </span>
          <A>{it.title}</A>
          <Count theme={theme} hint={it.hint}>
            {it.value}
          </Count>
        </>
      )
    }
    return [
      { key: list.key, mark: 'hard' as const, content: name },
      ...list.items.map((it, i) => ({
        key: `${list.key}-${it.title}`,
        mark: i === 0 ? ('none' as const) : ('soft' as const),
        content: item(i),
      })),
    ]
  })

  return (
    <Bleed theme={theme}>
      <div
        className="overflow-hidden rounded-lg text-[12.5px]"
        style={{ border: `1px solid ${theme.line}`, background: theme.panel }}
      >
        <div
          className="flex h-10 items-center px-3 text-[13px]"
          style={{ borderBottom: `1px solid ${theme.line}` }}
        >
          <span className="font-medium" style={{ color: theme.strong }}>
            Provisions
          </span>
          <Count theme={theme}>{n(section.total)}</Count>
        </div>
        <Flow items={categories} ruled={ruled} theme={theme} />
        {/* Ruled, the last line's own rule already closes the block. */}
        <div style={ruled ? undefined : { borderTop: `1px solid ${theme.line}` }}>
          <Flow items={lists} ruled={ruled} theme={theme} />
        </div>
      </div>
    </Bleed>
  )
}
