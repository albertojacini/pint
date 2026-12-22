// What the variants share: the color of a root Category, a Provision's row
// (icon, title, status, its children beneath), and the page heading.
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { ProvisionIcon } from '@/components/provisions/provision-icon'
import { palette, NEUTRAL } from '@/lib/icons/vocabulary.mjs'
import type { Root, Tree, TreeProvision } from './data'

export const colorOf = (root: string | null) => (root && palette[root as keyof typeof palette]) || NEUTRAL

const STATUS: Record<string, { label: string; dot: string }> = {
  active: { label: 'Active', dot: 'bg-emerald-500' },
  planned: { label: 'Planned', dot: 'bg-sky-500' },
  suspended: { label: 'Suspended', dot: 'bg-amber-500' },
  ended: { label: 'Ended', dot: 'bg-muted-foreground/50' },
}

/** The icon, or for a Provision Enrichment has not reached yet, an empty tile in its root's tint. */
export function Icon({ provision, size }: { provision: TreeProvision; size: number }) {
  if (provision.icon) return <ProvisionIcon icon={provision.icon} root={provision.root} size={size} />
  return (
    <span
      className="shrink-0"
      style={{ width: size, height: size, borderRadius: size * 0.22, background: `${colorOf(provision.root)}26` }}
    />
  )
}

export function StatusDot({ status, label = false }: { status: string | null; label?: boolean }) {
  const s = status ? STATUS[status] : null
  if (!s) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground" title={s.label}>
      <span className={cn('h-1.5 w-1.5 rounded-full', s.dot)} />
      {label && s.label}
    </span>
  )
}

/**
 * One Provision on one line, and its children indented beneath it along a
 * rule. `tagline` adds the tagline after the title where there is room.
 */
export function ProvisionRows({ provisions, tagline = false, size = 20 }: { provisions: TreeProvision[]; tagline?: boolean; size?: number }) {
  return (
    <ul>
      {provisions.map((p) => (
        <li key={p.slug}>
          <a href="#" className="group flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted/60">
            <Icon provision={p} size={size} />
            <span className="min-w-0 flex-1 truncate text-sm">
              <span className="group-hover:underline">{p.title}</span>
              {tagline && p.tagline && <span className="ml-2 hidden text-muted-foreground md:inline">{p.tagline}</span>}
            </span>
            <StatusDot status={p.status} />
          </a>
          {p.children.length > 0 && (
            <div className="ml-[18px] border-l pl-2">
              <ProvisionRows provisions={p.children} tagline={tagline} size={size} />
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

/** A count, set apart from the title it follows. */
export const Count = ({ children }: { children: ReactNode }) => (
  <span className="shrink-0 tabular-nums text-xs text-muted-foreground">{children}</span>
)

export function Heading({ tree, children }: { tree: Tree; children?: ReactNode }) {
  const surveyed = tree.roots.filter((r) => r.total > 0).length
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Provisions</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {tree.entity} · {tree.total} in place · {surveyed} of {tree.roots.length} policy areas surveyed
        </p>
      </div>
      {children}
    </header>
  )
}

/** The roots nothing has been found under yet, on one quiet line. */
export function NotSurveyed({ roots }: { roots: Root[] }) {
  if (!roots.length) return null
  return (
    <p className="mt-8 border-t pt-4 text-xs leading-relaxed text-muted-foreground">
      <span className="font-medium text-foreground/70">Not surveyed yet:</span> {roots.map((r) => r.title).join(' · ')}
    </p>
  )
}

/** Provisions with no Category, kept in sight under every layout. */
export function Unplaced({ provisions }: { provisions: TreeProvision[] }) {
  if (!provisions.length) return null
  return (
    <section className="mt-8 rounded-lg border border-dashed p-3">
      <h2 className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">No policy area yet</h2>
      <ProvisionRows provisions={provisions} />
    </section>
  )
}

export function Empty({ tree }: { tree: Tree }) {
  return (
    <div className="rounded-lg border border-dashed px-6 py-16 text-center">
      <p className="font-medium">Nothing surveyed yet</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Pint has not looked into {tree.entity} in any of its {tree.roots.length} policy areas.
      </p>
    </div>
  )
}
