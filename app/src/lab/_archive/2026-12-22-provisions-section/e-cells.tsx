export const idea =
  'Still running inline, but every name and number sits in a cell: the paragraph becomes a table whose cells flow and wrap, each root Category a filled cell that opens its run.'

import type { ReactNode } from 'react'
import type { Section } from './data'
import { A, Bleed, dark as theme, n, snake, tint } from './techy'

/** A run of cells that wraps; the hairlines are the gaps between them. */
function Cells({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-px overflow-hidden text-[12px]" style={{ background: theme.line }}>
      {children}
      {/* Fills the last row, so the grid closes on the right. */}
      <span className="grow-[999]" style={{ background: theme.panel }} />
    </div>
  )
}

function Cell({ children, head, fill }: { children: ReactNode; head?: boolean; fill?: string }) {
  return (
    <span
      className="flex h-7 grow items-center justify-between gap-3 whitespace-nowrap px-2.5"
      style={{ background: fill ?? (head ? theme.head : theme.panel) }}
    >
      {children}
    </span>
  )
}

const Count = ({ children, hint }: { children: ReactNode; hint?: string }) => (
  <span title={hint} className="tabular-nums" style={{ color: theme.dim }}>
    {children}
  </span>
)

export function SectionCells({ section }: { section: Section }) {
  return (
    <Bleed theme={theme}>
      <div className="overflow-hidden rounded-lg" style={{ border: `1px solid ${theme.line}` }}>
        <div
          className="flex h-10 items-center gap-2 px-3 text-[13px]"
          style={{ background: theme.panel, borderBottom: `1px solid ${theme.line}` }}
        >
          <span className="font-medium" style={{ color: theme.strong }}>
            provisions
          </span>
          <Count>{n(section.total)}</Count>
        </div>
        <Cells>
          {section.roots.flatMap((root) => [
            <Cell
              key={root.key}
              fill={root.total ? `color-mix(in oklab, ${tint(root.key, theme)} 14%, ${theme.panel})` : theme.head}
            >
              <A style={{ color: root.total ? tint(root.key, theme) : theme.dim, fontWeight: 600 }}>{root.title.toUpperCase()}</A>
              <Count>{root.total ? n(root.total) : '–'}</Count>
            </Cell>,
            ...root.areas.map((area) => (
              <Cell key={area.key}>
                <A>{area.title}</A>
                <Count>{n(area.count)}</Count>
              </Cell>
            )),
          ])}
        </Cells>
        {section.lists.map((list) => (
          <div key={list.key} style={{ borderTop: `1px solid ${theme.line}` }}>
            <Cells>
              <Cell head>
                <span style={{ color: theme.strong }}>{snake(list.title)}</span>
                <Count>{list.more > 0 ? `+${n(list.more)}` : ''}</Count>
              </Cell>
              {list.items.length === 0 && (
                <Cell>
                  <span style={{ color: theme.faint }}>null</span>
                </Cell>
              )}
              {list.items.map((item) => (
                <Cell key={item.title}>
                  <span className="truncate" style={{ maxWidth: '20rem' }}>
                    <span style={{ color: tint(item.root, theme) }}>▪</span> <A>{item.title}</A>
                  </span>
                  <Count hint={item.hint}>{item.value}</Count>
                </Cell>
              ))}
            </Cells>
          </div>
        ))}
      </div>
    </Bleed>
  )
}
