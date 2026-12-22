export const idea =
  'Three columns read left to right: pick a root Category, pick a sub-area, read its Provisions. On a phone the same path is one column at a time, with the way back on top.'
import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { Tree } from './data'
import { colorOf, Count, Empty, Heading, ProvisionRows, Unplaced } from './shared'

export function TreeColumns({ tree }: { tree: Tree }) {
  const surveyed = tree.roots.filter((r) => r.total > 0)
  const [rootKey, setRootKey] = useState(surveyed[0]?.key)
  const [areaKey, setAreaKey] = useState(surveyed[0]?.areas[0]?.key)
  // On a phone only one column shows: 0 roots, 1 sub-areas, 2 Provisions.
  const [depth, setDepth] = useState(0)
  useEffect(() => {
    setRootKey(surveyed[0]?.key)
    setAreaKey(surveyed[0]?.areas[0]?.key)
    setDepth(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset when the dataset changes
  }, [tree])

  if (!tree.total) {
    return (
      <>
        <Heading tree={tree} />
        <Empty tree={tree} />
      </>
    )
  }
  const root = tree.roots.find((r) => r.key === rootKey) ?? surveyed[0]
  const area = root.areas.find((a) => a.key === areaKey) ?? root.areas[0]
  const column = (n: number) => cn('min-w-0 md:block', depth === n ? 'block' : 'hidden')
  const item = (selected: boolean) =>
    cn('flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm', selected ? 'md:bg-muted md:font-medium' : 'hover:bg-muted/50')

  return (
    <div>
      <Heading tree={tree} />

      {depth > 0 && (
        <button type="button" onClick={() => setDepth(depth - 1)} className="mb-3 flex items-center gap-1 text-sm text-muted-foreground md:hidden">
          <ChevronLeft className="h-4 w-4" />
          {depth === 1 ? 'All policy areas' : root.title}
        </button>
      )}

      <div className="md:grid md:grid-cols-[minmax(0,15rem)_minmax(0,15rem)_minmax(0,1fr)] md:divide-x md:rounded-xl md:border">
        <nav className={cn(column(0), 'md:p-2')}>
          {tree.roots.map((r) => (
            <button
              key={r.key}
              type="button"
              disabled={!r.total}
              onClick={() => {
                setRootKey(r.key)
                setAreaKey(r.areas[0]?.key)
                setDepth(1)
              }}
              className={cn(item(r.key === root.key), !r.total && 'text-muted-foreground/60 hover:bg-transparent')}
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: r.total ? colorOf(r.key) : 'transparent', boxShadow: r.total ? undefined : 'inset 0 0 0 1px currentColor' }} />
              <span className="flex-1">{r.title}</span>
              {r.total > 0 && <Count>{r.total}</Count>}
              {r.total > 0 && <ChevronRight className="h-4 w-4 text-muted-foreground md:hidden" />}
            </button>
          ))}
        </nav>

        <nav className={cn(column(1), 'md:p-2')}>
          <h2 className="px-2.5 pb-2 text-lg font-semibold md:hidden">{root.title}</h2>
          {root.areas.map((a) => (
            <button
              key={a.key}
              type="button"
              onClick={() => {
                setAreaKey(a.key)
                setDepth(2)
              }}
              className={item(a.key === area.key)}
            >
              <span className="flex-1">{a.title}</span>
              <Count>{a.total}</Count>
              <ChevronRight className="h-4 w-4 text-muted-foreground md:hidden" />
            </button>
          ))}
        </nav>

        <section className={cn(column(2), 'md:p-3')}>
          <h2 className="flex items-baseline gap-2 px-2 pb-2">
            <span className="text-lg font-semibold">{area.title}</span>
            <Count>{area.total}</Count>
          </h2>
          <ProvisionRows provisions={area.provisions} tagline />
        </section>
      </div>

      <Unplaced provisions={tree.unplaced} />
    </div>
  )
}
