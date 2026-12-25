import type { Meta, StoryObj } from '@storybook/nextjs'
import { CompareDesktop, ComparePhone, variantStory, type LabVariant } from '../../frame'
import { SectionFrame, useSection } from './frame'
import type { Section } from './data'
import * as A from './a-current'
import * as B from './b-named-over-mass'
import * as C from './c-every-bar'
import * as D from './d-category-lanes'
import * as E from './e-staircase'
import * as F from './f-pulse-and-milestones'
import * as G from './g-heat-strip'
import * as H from './h-mayors-and-focus'
import * as I from './i-dense-skyline'
import * as J from './j-dense-rows'
import * as K from './k-dense-terms'
import * as L from './l-dense-swarm'
import * as M from './m-dense-lanes'

const meta: Meta = { title: 'Archive/2026-12-25 · Initiatives section' }
export default meta
type Story = StoryObj

// Each variant reads the dataset the frame's switch is on.
function On({ children }: { children: (section: Section) => React.ReactNode }) {
  return <>{children(useSection())}</>
}

const variants: LabVariant[] = [
  { id: 'A', name: 'Current', idea: A.idea, render: () => <On>{(s) => <A.SectionCurrent section={s} />}</On> },
  // B onward: one section around a timeline; only the timeline differs.
  { id: 'B', name: 'Named over mass', idea: B.idea, render: () => <On>{(s) => <B.SectionNamedOverMass section={s} />}</On> },
  { id: 'C', name: 'Every bar', idea: C.idea, render: () => <On>{(s) => <C.SectionEveryBar section={s} />}</On> },
  { id: 'D', name: 'Category lanes', idea: D.idea, render: () => <On>{(s) => <D.SectionCategoryLanes section={s} />}</On> },
  { id: 'E', name: 'Staircase', idea: E.idea, render: () => <On>{(s) => <E.SectionStaircase section={s} />}</On> },
  // F onward: four numbers, one or two small widgets, short lists; only the widgets differ.
  { id: 'F', name: 'Pulse and milestones', idea: F.idea, render: () => <On>{(s) => <F.SectionPulseAndMilestones section={s} />}</On> },
  { id: 'G', name: 'Heat strip', idea: G.idea, render: () => <On>{(s) => <G.SectionHeatStrip section={s} />}</On> },
  { id: 'H', name: 'Mayors and focus', idea: H.idea, render: () => <On>{(s) => <H.SectionMayorsAndFocus section={s} />}</On> },
  // I onward: F made dense, the diagrams side by side; only how the big projects are spread upward differs.
  { id: 'I', name: 'Dense, skyline', idea: I.idea, render: () => <On>{(s) => <I.SectionDenseSkyline section={s} />}</On> },
  { id: 'J', name: 'Dense, rows', idea: J.idea, render: () => <On>{(s) => <J.SectionDenseRows section={s} />}</On> },
  { id: 'K', name: 'Dense, terms', idea: K.idea, render: () => <On>{(s) => <K.SectionDenseTerms section={s} />}</On> },
  { id: 'L', name: 'Dense, swarm', idea: L.idea, render: () => <On>{(s) => <L.SectionDenseSwarm section={s} />}</On> },
  { id: 'M', name: 'Dense, lanes', idea: M.idea, render: () => <On>{(s) => <M.SectionDenseLanes section={s} />}</On> },
]

export const A_Current: Story = { name: 'A · Current', ...variantStory(variants, 'A', SectionFrame) }
export const B_NamedOverMass: Story = { name: 'B · Named over mass', ...variantStory(variants, 'B', SectionFrame) }
export const C_EveryBar: Story = { name: 'C · Every bar', ...variantStory(variants, 'C', SectionFrame) }
export const D_CategoryLanes: Story = { name: 'D · Category lanes', ...variantStory(variants, 'D', SectionFrame) }
export const E_Staircase: Story = { name: 'E · Staircase', ...variantStory(variants, 'E', SectionFrame) }
export const F_PulseAndMilestones: Story = { name: 'F · Pulse and milestones', ...variantStory(variants, 'F', SectionFrame) }
export const G_HeatStrip: Story = { name: 'G · Heat strip', ...variantStory(variants, 'G', SectionFrame) }
export const H_MayorsAndFocus: Story = { name: 'H · Mayors and focus', ...variantStory(variants, 'H', SectionFrame) }
export const I_DenseSkyline: Story = { name: 'I · Dense, skyline', ...variantStory(variants, 'I', SectionFrame) }
export const J_DenseRows: Story = { name: 'J · Dense, rows', ...variantStory(variants, 'J', SectionFrame) }
export const K_DenseTerms: Story = { name: 'K · Dense, terms', ...variantStory(variants, 'K', SectionFrame) }
export const L_DenseSwarm: Story = { name: 'L · Dense, swarm', ...variantStory(variants, 'L', SectionFrame) }
export const M_DenseLanes: Story = { name: 'M · Dense, lanes', ...variantStory(variants, 'M', SectionFrame) }

export const Compare_Desktop: Story = {
  name: 'Compare · Desktop',
  render: () => <CompareDesktop variants={variants} Frame={SectionFrame} />,
}

export const Compare_Phone: Story = {
  name: 'Compare · Phone',
  render: () => <ComparePhone variants={variants} Frame={SectionFrame} />,
}
