export const idea =
  'Two small diagrams under four numbers: what was launched and delivered each year, as columns, then the biggest projects of the last five years and the next four as dots on a line.'

import type { Section } from './data'
import { MilestoneDots, OverviewSection, YearColumns } from './simple'

export function SectionPulseAndMilestones({ section }: { section: Section }) {
  return (
    <OverviewSection section={section}>
      <YearColumns section={section} />
      <MilestoneDots section={section} title="The big ones: just landed, and owed next" back={5} />
    </OverviewSection>
  )
}
