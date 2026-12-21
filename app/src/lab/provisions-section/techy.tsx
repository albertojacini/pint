// What the techy variants (D onward) share: a monospace face, two sets of
// tokens (dark and light), the page-wide background, and the console panel D
// renders.
import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { palette, NEUTRAL } from '@/lib/icons/vocabulary.mjs'
import type { List, Section } from './data'

export const MONO = '"Geist Mono", "JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace'

export type Theme = {
  dark: boolean
  /** The page, the panel on it, and the hairlines. */
  bg: string
  panel: string
  head: string
  line: string
  /** Text, from loudest to quietest. */
  strong: string
  text: string
  dim: string
  faint: string
}

export const dark: Theme = {
  dark: true,
  bg: '#0b0b0b',
  panel: '#131313',
  head: '#181818',
  line: '#272727',
  strong: '#f1f1f1',
  text: '#c6c6c6',
  dim: '#777777',
  faint: '#404040',
}

export const light: Theme = {
  dark: false,
  bg: '#f5f5f4',
  panel: '#ffffff',
  head: '#fafafa',
  line: '#e4e4e2',
  strong: '#0a0a0a',
  text: '#2b2b2b',
  dim: '#8a8a86',
  faint: '#c2c2bd',
}

/** A root Category's color, lightened on a dark page so it stays legible. */
export function tint(root: string, theme: Theme) {
  const color = palette[root as keyof typeof palette] ?? NEUTRAL
  return theme.dark ? `color-mix(in oklab, ${color} 50%, white)` : color
}

/** Paints the whole page behind the variant, past the frame's padding. */
export function Bleed({ theme, children, style }: { theme: Theme; children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      style={{
        fontFamily: MONO,
        background: theme.bg,
        color: theme.text,
        boxShadow: `0 0 0 100vmax ${theme.bg}`,
        clipPath: 'inset(-2rem -100vmax -4rem)',
        fontFeatureSettings: '"zero" 1',
        ...style,
      }}
    >
      {children}
    </div>
  )
}

export const A = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
  <a href="#" className="hover:underline" style={style}>
    {children}
  </a>
)

export const snake = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')

export const n = (x: number) => x.toLocaleString('en')

/** A strip above a block: its name, and a quiet note beside it, like a column header and its type. */
export function Strip({ theme, name, note, right }: { theme: Theme; name: string; note?: string; right?: string }) {
  return (
    <div
      className="flex h-7 items-center gap-2 px-3 text-[11px]"
      style={{ background: theme.head, borderBottom: `1px solid ${theme.line}` }}
    >
      <span style={{ color: theme.strong }}>{name}</span>
      {note && <span style={{ color: theme.dim }}>{note}</span>}
      {right && (
        <span className="ml-auto tabular-nums" style={{ color: theme.dim }}>
          {right}
        </span>
      )}
    </div>
  )
}

function ConsoleList({ list, theme }: { list: List; theme: Theme }) {
  return (
    <section className="min-w-0" style={{ background: theme.panel }}>
      <Strip theme={theme} name={snake(list.title)} note="tag" right={list.more > 0 ? `+${n(list.more)}` : undefined} />
      <p className="px-3 py-2 text-[12.5px] leading-6">
        {list.items.length === 0 && <span style={{ color: theme.faint }}>null</span>}
        {list.items.map((item) => (
          <Fragment key={item.title}>
            <span className="mr-4 sm:whitespace-nowrap">
              <span style={{ color: tint(item.root, theme) }}>▪</span> <A>{item.title}</A>{' '}
              <span title={item.hint} className="tabular-nums" style={{ color: theme.dim }}>
                {item.value}
              </span>
            </span>{' '}
          </Fragment>
        ))}
      </p>
    </section>
  )
}

/** The inline section as a console panel: a toolbar, header strips, hairlines, one face. */
export function Console({ section, theme }: { section: Section; theme: Theme }) {
  const areas = section.roots.reduce((sum, r) => sum + r.areas.length, 0)
  return (
    <Bleed theme={theme}>
      <div className="overflow-hidden rounded-lg" style={{ border: `1px solid ${theme.line}`, background: theme.panel }}>
        <div className="flex h-10 items-center gap-2 px-3 text-[13px]" style={{ borderBottom: `1px solid ${theme.line}` }}>
          <span className="font-medium" style={{ color: theme.strong }}>
            provisions
          </span>
          <span className="tabular-nums" style={{ color: theme.dim }}>
            {n(section.total)}
          </span>
          <span className="ml-auto text-[11px] max-sm:hidden" style={{ color: theme.dim }}>
            {section.entity}
          </span>
        </div>
        <Strip theme={theme} name="by_category" note="tree" right={`${section.roots.length} roots · ${areas} areas`} />
        <p className="px-3 py-2 text-[12.5px] leading-6">
          {section.roots.map((root) => (
            <Fragment key={root.key}>
              <span className="sm:whitespace-nowrap">
                <A style={{ color: root.total ? tint(root.key, theme) : theme.dim, fontWeight: root.total ? 600 : 400 }}>
                  {root.title.toUpperCase()}
                </A>{' '}
                <span className="tabular-nums" style={{ color: theme.dim }}>
                  {root.total ? n(root.total) : '–'}
                </span>
              </span>{' '}
              {root.areas.map((area, i) => (
                <Fragment key={area.key}>
                  <span className="whitespace-nowrap">
                    <A>{area.title}</A>{' '}
                    <span className="tabular-nums" style={{ color: theme.dim }}>
                      {n(area.count)}
                    </span>
                    {i < root.areas.length - 1 && <span style={{ color: theme.faint }}> ·</span>}
                  </span>{' '}
                </Fragment>
              ))}
              <span className="inline-block w-4" />{' '}
            </Fragment>
          ))}
        </p>
        {/* The hairlines between the lists are the gaps of the grid. */}
        <div className="grid grid-cols-1 gap-px md:grid-cols-2" style={{ background: theme.line, borderTop: `1px solid ${theme.line}` }}>
          {section.lists.map((list) => (
            <ConsoleList key={list.key} list={list} theme={theme} />
          ))}
        </div>
      </div>
    </Bleed>
  )
}
