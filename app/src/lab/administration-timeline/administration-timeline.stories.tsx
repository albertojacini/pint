import type { Meta, StoryObj } from '@storybook/nextjs'
import { CompareDesktop, ComparePhone, LabFrame, type LabVariant } from '../frame'
import { milan } from './data'
import { AdministrationTimeline } from './a-lanes-and-digest'

const meta: Meta = { title: 'Lab/Administration timeline' }
export default meta
type Story = StoryObj

const variants: LabVariant[] = [{ id: 'A', name: 'Lanes and digest', render: () => <AdministrationTimeline {...milan} /> }]

export const A_LanesAndDigest: Story = {
  name: 'A · Lanes and digest',
  parameters: {
    docs: {
      description: {
        story:
          'One shared time axis for terms, giunta changes, Provisions, events and indicators, read as multi-year lanes beside a news-style digest of the selected range.',
      },
    },
  },
  render: () => (
    <LabFrame>
      <AdministrationTimeline {...milan} />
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
