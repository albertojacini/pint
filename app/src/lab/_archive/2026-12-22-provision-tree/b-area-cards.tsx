export const idea =
  'Every sub-area is a card that already shows its first Provisions and says how many more it holds, so something real is on screen before anything is opened.'
import { useState } from 'react'
import type { Area, Root, Tree } from './data'
import { colorOf, Count, Empty, Heading, NotSurveyed, ProvisionRows, Unplaced } from './shared'

// How many top-level Provisions a card shows before it is opened.
const SHOWN = 5

function AreaCard({ root, area }: { root: Root; area: Area }) {
  const [open, setOpen] = useState(false)
  const hidden = area.provisions.length - SHOWN
  // Closed, the Provisions that hold others come first, each showing how many
  // it holds instead of listing them: the card's five lines cover the most.
  const parentsFirst = [...area.provisions].sort((a, b) => b.children.length - a.children.length)
  const shown = open ? area.provisions : parentsFirst.slice(0, SHOWN).map((p) => ({ ...p, children: [] }))
  const inside = new Map(area.provisions.map((p) => [p.slug, p.children.length]))
  return (
    <article className="flex min-w-0 flex-col rounded-xl border bg-card p-3">
      <h3 className="flex items-baseline gap-2 px-2 pb-2">
        <span className="flex-1 font-semibold leading-snug">{area.title}</span>
        <Count>{area.total}</Count>
      </h3>
      {open ? (
        <ProvisionRows provisions={shown} />
      ) : (
        <ul>
          {shown.map((p) => (
            <li key={p.slug} className="relative">
              <ProvisionRows provisions={[p]} />
              {inside.get(p.slug)! > 0 && (
                <span
                  className="pointer-events-none absolute right-6 top-1/2 -translate-y-1/2 rounded-full px-1.5 text-[11px] font-medium text-white"
                  style={{ background: colorOf(root.key) }}
                >
                  +{inside.get(p.slug)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {(hidden > 0 || area.total > area.provisions.length) && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="mt-auto px-2 pt-2 text-left text-xs font-medium underline-offset-4 hover:underline"
          style={{ color: colorOf(root.key) }}
        >
          {open ? 'Show fewer' : `Show all ${area.total}`}
        </button>
      )}
    </article>
  )
}

export function TreeAreaCards({ tree }: { tree: Tree }) {
  if (!tree.total) {
    return (
      <>
        <Heading tree={tree} />
        <Empty tree={tree} />
      </>
    )
  }
  return (
    <div>
      <Heading tree={tree} />
      <div className="space-y-10">
        {tree.roots
          .filter((r) => r.total > 0)
          .map((root) => (
            <section key={root.key}>
              <h2 className="mb-3 flex items-center gap-2.5">
                <span className="h-3 w-3 rounded-sm" style={{ background: colorOf(root.key) }} />
                <span className="text-lg font-semibold">{root.title}</span>
                <Count>{root.total}</Count>
              </h2>
              <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 lg:grid-cols-3">
                {root.areas.map((area) => (
                  <AreaCard key={area.key} root={root} area={area} />
                ))}
              </div>
            </section>
          ))}
      </div>
      <Unplaced provisions={tree.unplaced} />
      <NotSurveyed roots={tree.roots.filter((r) => r.total === 0)} />
    </div>
  )
}
