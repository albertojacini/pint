import type { Meta, StoryObj } from '@storybook/nextjs'
import { CompareDesktop, ComparePhone, variantStory, type LabVariant } from '../../frame'
import { ItalianFrame } from './frame'
import { milano, odd } from './data'
import * as A from './a-current'
import * as B from './b-every-project'
import * as C from './c-soft-fields'

const meta: Meta = { title: 'Archive/2027-01-01 · Initiatives timeline' }
export default meta
type Story = StoryObj

const variants: LabVariant[] = [
  { id: 'A', name: 'Current', idea: A.idea, render: () => <A.Current projects={milano} /> },
  { id: 'B', name: 'Every project', idea: B.idea, render: () => <B.EveryProject projects={milano} /> },
  { id: 'C', name: 'Soft fields', idea: C.idea, render: () => <C.SoftFields projects={milano} /> },
]

export const A_Current: Story = { name: 'A · Current', ...variantStory(variants, 'A', ItalianFrame) }
export const B_EveryProject: Story = { name: 'B · Every project', ...variantStory(variants, 'B', ItalianFrame) }
export const C_SoftFields: Story = { name: 'C · Soft fields', ...variantStory(variants, 'C', ItalianFrame) }

/** B on hand-written awkward projects. */
export const B_Odd: Story = {
  name: 'B · Odd cases',
  render: () => (
    <ItalianFrame>
      <B.EveryProject projects={odd} />
    </ItalianFrame>
  ),
}

/** C on the same ones. */
export const C_Odd: Story = {
  name: 'C · Odd cases',
  render: () => (
    <ItalianFrame>
      <C.SoftFields projects={odd} />
    </ItalianFrame>
  ),
}

export const Compare_Desktop: Story = {
  name: 'Compare · Desktop',
  render: () => <CompareDesktop variants={variants} Frame={ItalianFrame} />,
}
export const Compare_Phone: Story = {
  name: 'Compare · Phone',
  render: () => <ComparePhone variants={variants} Frame={ItalianFrame} />,
}
