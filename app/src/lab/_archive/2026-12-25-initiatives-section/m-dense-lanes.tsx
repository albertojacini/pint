export const idea =
  'L with a thin lane per policy area, every dot on its line: the eight heaviest areas named, the rest together. Color is free to say how each project stands: green delivered, amber overdue, hollow under way.'

import type { Section } from './data'
import { AHEAD, OverviewSection, ProjectSwarm, YearColumns } from './simple'

export function SectionDenseLanes({ section }: { section: Section }) {
  return (
    <OverviewSection section={section} dense>
      <ProjectSwarm section={section} lanes count={60} />
      <YearColumns section={section} ahead={AHEAD} />
    </OverviewSection>
  )
}
