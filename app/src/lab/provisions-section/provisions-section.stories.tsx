import type { Meta, StoryObj } from '@storybook/nextjs'
import { CompareDesktop, ComparePhone, variantStory, type LabVariant } from '../frame'
import { SectionFrame, useSection } from './frame'
import type { Section } from './data'
import * as A from './a-lines'
import * as B from './b-inline'
import * as C from './c-wrapped-lines'

const meta: Meta = { title: 'Lab/Provisions section' }
export default meta
type Story = StoryObj

// Each variant reads the dataset the frame's switch is on.
function On({ children }: { children: (section: Section) => React.ReactNode }) {
  return <>{children(useSection())}</>
}

const variants: LabVariant[] = [
  { id: 'A', name: 'Lines', idea: A.idea, render: () => <On>{(s) => <A.SectionLines section={s} />}</On> },
  { id: 'B', name: 'Inline', idea: B.idea, render: () => <On>{(s) => <B.SectionInline section={s} />}</On> },
  { id: 'C', name: 'Wrapped lines', idea: C.idea, render: () => <On>{(s) => <C.SectionWrappedLines section={s} />}</On> },
]

export const A_Lines: Story = { name: 'A · Lines', ...variantStory(variants, 'A', SectionFrame) }
export const B_Inline: Story = { name: 'B · Inline', ...variantStory(variants, 'B', SectionFrame) }
export const C_WrappedLines: Story = { name: 'C · Wrapped lines', ...variantStory(variants, 'C', SectionFrame) }

export const Compare_Desktop: Story = {
  name: 'Compare · Desktop',
  render: () => <CompareDesktop variants={variants} Frame={SectionFrame} />,
}

export const Compare_Phone: Story = {
  name: 'Compare · Phone',
  render: () => <ComparePhone variants={variants} Frame={SectionFrame} />,
}
