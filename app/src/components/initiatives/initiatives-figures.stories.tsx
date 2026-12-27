import type { Meta, StoryObj } from '@storybook/nextjs'
import { InitiativesFigures } from './initiatives-figures'

const meta: Meta<typeof InitiativesFigures> = {
  title: 'Components/Initiatives/Initiatives figures',
  component: InitiativesFigures,
  decorators: [
    (Story) => (
      <main className="container pt-8 pb-16">
        <Story />
      </main>
    ),
  ],
}
export default meta
type Story = StoryObj<typeof InitiativesFigures>

export const Described: Story = {
  args: { figures: { known: 151, open: 99, openWithDeadline: 41, overdue: 26, deliveredInTerm: 13 }, since: 2021 },
}

/** No deadline known, no Administration on record. */
export const Sparse: Story = {
  args: { figures: { known: 12, open: 9, openWithDeadline: 0, overdue: 0, deliveredInTerm: null }, since: null },
}

/** No Initiative has a status: the line is left out. */
export const Unknown: Story = {
  args: { figures: { known: 0, open: 0, openWithDeadline: 0, overdue: 0, deliveredInTerm: null }, since: 2021 },
}
