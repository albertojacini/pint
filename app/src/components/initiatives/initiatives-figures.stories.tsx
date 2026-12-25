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
  args: { figures: { known: 151, open: 99, late: 26, deliveredInTerm: 13, due: 67, onTime: 16 }, since: 2021 },
}

/** Nothing late, nothing due yet, no Administration on record. */
export const Sparse: Story = {
  args: { figures: { known: 12, open: 9, late: 0, deliveredInTerm: null, due: 0, onTime: 0 }, since: null },
}

/** No Initiative has a status: the line is left out. */
export const Unknown: Story = {
  args: { figures: { known: 0, open: 0, late: 0, deliveredInTerm: null, due: 0, onTime: 0 }, since: 2021 },
}
