// A page's sections, told apart by lines that span the whole screen: a thicker
// one above a section, a thin one above a subsection. The title sits right
// below its line; only space separates it from what follows. No other lines.
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { SectionL1Title, SectionL2Title } from './typography'

/** Spans the screen from inside the page's container, without widening the page: a clipped shadow. */
const Rule = ({ thick }: { thick?: boolean }) => (
  <div
    aria-hidden
    className={cn('bg-rule', thick ? 'h-0.5' : 'h-px')}
    style={{ boxShadow: '0 0 0 100vmax hsl(var(--rule))', clipPath: 'inset(0 -100vmax)' }}
  />
)

interface RuledSectionProps {
  id: string
  title: string
  action?: ReactNode
  /** What comes before the subsections, or all there is. */
  intro?: ReactNode
  /** RuledSubsections. */
  children?: ReactNode
}

export function RuledSection({ id, title, action, intro, children }: RuledSectionProps) {
  return (
    <section id={id} className="scroll-mt-24">
      <Rule thick />
      <div className="pb-10 pt-2">
        <div className="flex items-baseline justify-between gap-4">
          <SectionL1Title>{title}</SectionL1Title>
          {action}
        </div>
        {intro && <div className="mt-5">{intro}</div>}
      </div>
      {children}
    </section>
  )
}

export function RuledSubsection({
  title,
  action,
  children,
}: {
  title: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div>
      <Rule />
      <div className="pb-10 pt-2">
        <div className="flex items-baseline justify-between gap-4">
          <SectionL2Title className="mb-0">{title}</SectionL2Title>
          {action}
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  )
}
