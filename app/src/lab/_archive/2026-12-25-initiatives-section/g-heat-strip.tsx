export const idea =
  'One diagram: a strip of years shaded by how much was launched and delivered, with the biggest projects sitting on it as dots, over the whole record.'

import type { Section } from './data'
import { MilestoneDots, OverviewSection } from './simple'

export function SectionHeatStrip({ section }: { section: Section }) {
  return (
    <OverviewSection section={section}>
      <MilestoneDots section={section} title="Busy years and big projects" heat count={16} rows={2} />
    </OverviewSection>
  )
}
