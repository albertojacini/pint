export const idea =
  'One outline, read top to bottom: root Categories are headings, sub-areas are rows that open in place, and Provisions sit inside with their children indented.'
import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { Tree } from './data'
import { colorOf, Count, Empty, Heading, NotSurveyed, ProvisionRows, Unplaced } from './shared'

export function TreeOutline({ tree }: { tree: Tree }) {
  const roots = tree.roots.filter((r) => r.total > 0)
  const all = roots.flatMap((r) => r.areas.map((a) => `${r.key}/${a.key}`))
  // Closed to start with: the first thing read is the shape, two levels deep.
  const [open, setOpen] = useState<Set<string>>(new Set())
  const toggle = (id: string) =>
    setOpen((was) => {
      const next = new Set(was)
      if (!next.delete(id)) next.add(id)
      return next
    })

  if (!tree.total) {
    return (
      <>
        <Heading tree={tree} />
        <Empty tree={tree} />
      </>
    )
  }
  return (
    <div className="max-w-3xl">
      <Heading tree={tree}>
        <button
          type="button"
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
          onClick={() => setOpen(open.size === all.length ? new Set() : new Set(all))}
        >
          {open.size === all.length ? 'Collapse all' : 'Expand all'}
        </button>
      </Heading>

      <div className="space-y-8">
        {roots.map((root) => (
          <section key={root.key}>
            <h2 className="flex items-baseline gap-3 border-b-2 pb-2" style={{ borderColor: colorOf(root.key) }}>
              <span className="text-sm font-semibold uppercase tracking-wide" style={{ color: colorOf(root.key) }}>
                {root.title}
              </span>
              <Count>{root.total}</Count>
            </h2>
            <ul className="divide-y">
              {root.areas.map((area) => {
                const id = `${root.key}/${area.key}`
                const isOpen = open.has(id)
                return (
                  <li key={area.key}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggle(id)}
                      className="flex w-full items-center gap-2 py-2.5 text-left hover:bg-muted/40"
                    >
                      <ChevronRight className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-90')} />
                      <span className="flex-1 font-medium">{area.title}</span>
                      <Count>{area.total}</Count>
                    </button>
                    {isOpen && (
                      <div className="pb-3 pl-4">
                        <ProvisionRows provisions={area.provisions} tagline />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>

      <Unplaced provisions={tree.unplaced} />
      <NotSurveyed roots={tree.roots.filter((r) => r.total === 0)} />
    </div>
  )
}
