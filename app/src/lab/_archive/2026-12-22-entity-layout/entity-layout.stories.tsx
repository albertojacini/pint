import type { Meta, StoryObj } from '@storybook/nextjs'
import { CompareDesktop, ComparePhone, variantStory, type LabVariant } from '../../frame'
import { EntityFrame, ThemedEntityFrame } from './frame'
import * as A from './a-current'
import * as B from './b-side-headings'
import * as C from './c-wayfinding'
import * as D from './d-one-at-a-time'
import * as E from './e-folded-index'
import * as F from './f-console'
import * as G from './g-ruled-console'

const meta: Meta = { title: 'Archive/2026-12-22 · Entity layout' }
export default meta
type Story = StoryObj

const variants: LabVariant[] = [
  { id: 'A', name: 'Current', idea: A.idea, render: () => <A.CurrentLayout /> },
  { id: 'B', name: 'Side headings', idea: B.idea, render: () => <B.SideHeadings /> },
  { id: 'C', name: 'Wayfinding', idea: C.idea, render: () => <C.Wayfinding /> },
  { id: 'D', name: 'One at a time', idea: D.idea, render: () => <D.OneAtATime /> },
  { id: 'E', name: 'Folded index', idea: E.idea, render: () => <E.FoldedIndex /> },
  { id: 'F', name: 'Console', idea: F.idea, render: () => <F.Console /> },
  { id: 'G', name: 'Ruled console', idea: G.idea, render: () => <G.RuledConsole /> },
]

export const A_Current: Story = { name: 'A · Current', ...variantStory(variants, 'A', EntityFrame) }
export const B_SideHeadings: Story = { name: 'B · Side headings', ...variantStory(variants, 'B', EntityFrame) }
export const C_Wayfinding: Story = { name: 'C · Wayfinding', ...variantStory(variants, 'C', EntityFrame) }
export const D_OneAtATime: Story = { name: 'D · One at a time', ...variantStory(variants, 'D', EntityFrame) }
export const E_FoldedIndex: Story = { name: 'E · Folded index', ...variantStory(variants, 'E', EntityFrame) }
export const F_Console: Story = { name: 'F · Console', ...variantStory(variants, 'F', EntityFrame) }
export const G_RuledConsole: Story = { name: 'G · Ruled console', ...variantStory(variants, 'G', ThemedEntityFrame) }

export const Compare_Desktop: Story = {
  name: 'Compare · Desktop',
  render: () => <CompareDesktop variants={variants} Frame={EntityFrame} />,
}

export const Compare_Phone: Story = {
  name: 'Compare · Phone',
  render: () => <ComparePhone variants={variants} Frame={EntityFrame} />,
}
