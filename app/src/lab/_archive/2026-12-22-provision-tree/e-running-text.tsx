export const idea =
  'The tree read as prose: each sub-area is one paragraph where its Provisions run inline like words, children in brackets after their parent, so a whole policy area fits in a few lines.'
import { Fragment } from 'react'
import type { Tree, TreeProvision } from './data'
import { colorOf, Count, Empty, Heading, NotSurveyed, StatusDot, Unplaced } from './shared'

/** The square sticks to the title's first word, so a line never ends on a lone square. */
function Title({ provision, square }: { provision: TreeProvision; square: boolean }) {
  const [first, ...rest] = provision.title.split(' ')
  return (
    <a href="#" className="hover:underline" title={provision.tagline ?? undefined}>
      <span className="whitespace-nowrap">
        {square && (
          <span
            className="mr-1.5 inline-block h-1.5 w-1.5 rounded-[1px] align-middle"
            style={{ background: colorOf(provision.root) }}
          />
        )}
        {first}
      </span>
      {rest.length > 0 && ` ${rest.join(' ')}`}
    </a>
  )
}

/** Provisions as words. Top level: a square in the root's color before each. Nested: a comma list. */
function Run({ nodes, nested = false }: { nodes: TreeProvision[]; nested?: boolean }) {
  return nodes.map((p, i) => (
    <Fragment key={p.slug}>
      {nested && i > 0 && ', '}
      <span className={nested ? undefined : 'mr-3.5'}>
        <Title provision={p} square={!nested} />
        {p.status && p.status !== 'active' && (
          <span className="ml-1 align-middle">
            <StatusDot status={p.status} />
          </span>
        )}
        {p.children.length > 0 && (
          <span className="text-muted-foreground">
            {' ('}
            <Run nodes={p.children} nested />
            {')'}
          </span>
        )}
      </span>
    </Fragment>
  ))
}

export function TreeRunningText({ tree }: { tree: Tree }) {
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
    <div className="max-w-3xl">
      <Heading tree={tree} />
      <div className="space-y-7">
        {roots.map((root) => (
          <section key={root.key}>
            <h2 className="mb-2 flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: colorOf(root.key) }} />
              <span className="font-semibold">{root.title}</span>
              <Count>{root.total}</Count>
            </h2>
            <div className="space-y-2">
              {root.areas.map((area) => (
                <p key={area.key} className="text-sm leading-6">
                  <span className="mr-1 font-medium">{area.title}</span>
                  <span className="mr-3">
                    <Count>{area.total}</Count>
                  </span>
                  <Run nodes={area.provisions} />
                </p>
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
