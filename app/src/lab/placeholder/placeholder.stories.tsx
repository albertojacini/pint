import type { Meta, StoryObj } from '@storybook/nextjs'
import { CompareDesktop, ComparePhone, LabFrame, type LabVariant } from '../frame'
import { PlainList } from './a-plain-list'

const meta: Meta = { title: 'Lab/Placeholder' }
export default meta
type Story = StoryObj

const variants: LabVariant[] = [{ id: 'A', name: 'Plain list', render: () => <PlainList /> }]

export const A_PlainList: Story = {
  name: 'A · Plain list',
  parameters: {
    docs: { description: { story: 'The items as a plain bulleted list, the baseline every other variant is judged against.' } },
  },
  render: () => (
    <LabFrame>
      <PlainList />
    </LabFrame>
  ),
}

export const Compare_Desktop: Story = {
  name: 'Compare · Desktop',
  render: () => <CompareDesktop variants={variants} />,
}

export const Compare_Phone: Story = {
  name: 'Compare · Phone',
  render: () => <ComparePhone variants={variants} />,
}
