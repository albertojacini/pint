export const idea =
  'No time axis at all: one row per mayor showing what became of the projects they launched, then one bar of where the effort goes by policy area.'

import type { Section } from './data'
import { AdministrationRecord, EffortBar, OverviewSection } from './simple'

export function SectionMayorsAndFocus({ section }: { section: Section }) {
  return (
    <OverviewSection section={section}>
      <AdministrationRecord section={section} />
      <EffortBar section={section} />
    </OverviewSection>
  )
}
