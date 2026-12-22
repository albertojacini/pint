export const idea =
  'A opened up and packed tight: every sub-area is open, its name in a gutter beside its Provisions, one Provision to a short line with its children trailing on the same line.'
import { Fragment } from 'react'
import type { Tree, TreeProvision } from './data'
import { colorOf, Count, Empty, Heading, Icon, NotSurveyed, StatusDot, Unplaced } from './shared'

/** Children and their own children, inline: "Linea M4 (Tratta San Cristoforo - Buccinasco), Linea M5". */
function Trail({ nodes }: { nodes: TreeProvision[] }) {
  return nodes.map((c, i) => (
    <Fragment key={c.slug}>
      {i > 0 && ', '}
      <a href="#" className="hover:text-foreground hover:underline">
        {c.title}
      </a>
      {c.children.length > 0 && (
        <>
          {' ('}
          <Trail nodes={c.children} />
          {')'}
        </>
      )}
    </Fragment>
  ))
}

function Line({ provision }: { provision: TreeProvision }) {
  return (
    <li className="flex h-6 min-w-0 items-center gap-2 text-[13px]">
      <Icon provision={provision} size={14} />
      <a href="#" className="max-w-[70%] shrink-0 truncate hover:underline" title={provision.tagline ?? undefined}>
        {provision.title}
      </a>
      {/* Active is the norm: only the exceptions are marked. */}
      {provision.status !== 'active' && <StatusDot status={provision.status} />}
      {provision.children.length > 0 && (
        <span className="min-w-0 truncate text-muted-foreground">
          <Trail nodes={provision.children} />
        </span>
      )}
    </li>
  )
}

export function TreeDenseOutline({ tree }: { tree: Tree }) {
  const roots = tree.roots.filter((r) => r.total > 0)
  if (!tree.total) {
    return (
      <>
        <Heading tree={tree} />
        <Empty tree={tree} />
      </>
    )
  }
  return (
    <div className="max-w-4xl">
      <Heading tree={tree} />
      <div className="space-y-6">
        {roots.map((root) => (
          <section key={root.key}>
            <h2 className="flex items-baseline gap-2 border-b pb-1 text-sm font-semibold" style={{ borderColor: colorOf(root.key) }}>
              <span style={{ color: colorOf(root.key) }}>{root.title}</span>
              <Count>{root.total}</Count>
            </h2>
            <div className="divide-y divide-border/60">
              {root.areas.map((area) => (
                <div key={area.key} className="grid gap-x-4 py-1.5 sm:grid-cols-[11rem_1fr]">
                  <div className="flex items-baseline gap-1.5 text-xs font-medium leading-6 text-muted-foreground">
                    <span className="truncate">{area.title}</span>
                    <Count>{area.total}</Count>
                  </div>
                  <ul className="min-w-0">
                    {area.provisions.map((p) => (
                      <Line key={p.slug} provision={p} />
                    ))}
                  </ul>
                </div>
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
