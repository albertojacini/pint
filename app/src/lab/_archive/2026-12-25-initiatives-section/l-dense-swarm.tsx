export const idea =
  'One line of time across the whole width, the mayors side by side: every big project a dot where it started, its whole life drawn as a line when pointed at, and a switch that moves the dots to where they ended or are due.'

import type { Section } from './data'
import { AHEAD, OverviewSection, ProjectSwarm, YearColumns } from './simple'

export function SectionDenseSwarm({ section }: { section: Section }) {
  return (
    <OverviewSection section={section} dense>
      <ProjectSwarm section={section} />
      <YearColumns section={section} ahead={AHEAD} />
    </OverviewSection>
  )
}
