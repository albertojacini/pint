// What the overview's Provisions and Initiatives sections share: records
// counted by root Category and sub-area, and the lines of their short lists.
// This file has no imports so it can run under `node --test` as is.

export type CategoryNode = { id: string; key: string; parentId: string | null; title: string }

/** A Category directly under a root, and how many of the Entity's records are in it or below it. */
export type SectionArea = { key: string; title: string; count: number }
/** A root Category: every one is listed, in the tree's order, those with nothing too. */
export type SectionRoot = { key: string; title: string; total: number; areas: SectionArea[] }
/** One line of a list: a record, the key of its root Category, and a date. */
export type SectionItem = {
  id: string
  slug: string
  title: string
  root: string | null
  date: string | null
}

/** A Category's path from its root: [root, sub-area, …]. */
function pathOf(tree: CategoryNode[], id: string | null): CategoryNode[] {
  const out: CategoryNode[] = []
  for (let c = tree.find((x) => x.id === id); c; c = tree.find((x) => x.id === c!.parentId)) out.unshift(c)
  return out
}

export function rootKeyOf(tree: CategoryNode[], id: string | null): string | null {
  return pathOf(tree, id)[0]?.key ?? null
}

/** categoryIds: the Category of each record, one entry per record. */
export function countByCategory(
  tree: CategoryNode[],
  categoryIds: Array<string | null>
): SectionRoot[] {
  const counts = new Map<string, number>()
  for (const id of categoryIds) {
    // A record on the root itself is counted in the root alone.
    for (const c of pathOf(tree, id).slice(0, 2)) counts.set(c.id, (counts.get(c.id) ?? 0) + 1)
  }
  return tree
    .filter((c) => c.parentId === null)
    .map((root) => ({
      key: root.key,
      title: root.title,
      total: counts.get(root.id) ?? 0,
      areas: tree
        .filter((c) => c.parentId === root.id && counts.has(c.id))
        .map((c) => ({ key: c.key, title: c.title, count: counts.get(c.id)! }))
        .sort((a, b) => b.count - a.count),
    }))
}

/** The days a root Category of an Entity was last swept and last described (gov_coverage), null when never. */
export type RootCoverage = { key: string; sweptOn: string | null; describedOn: string | null }

/** What to say next to a root Category: nobody has looked there, or its records are listed and not yet described. The key of its message. */
export function coverageNote(coverage: RootCoverage[], root: string): 'notYetCovered' | 'listedOnly' | null {
  const days = coverage.find((c) => c.key === root)
  if (!days?.sweptOn) return 'notYetCovered'
  return days.describedOn ? null : 'listedOnly'
}
