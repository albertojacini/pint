import type { Meta, StoryObj } from '@storybook/nextjs'
import { RuledSection, RuledSubsection } from './ruled-section'

const meta: Meta<typeof RuledSection> = {
  title: 'Components/Custom UI/Ruled section',
  component: RuledSection,
  decorators: [
    (Story) => (
      <main className="container pt-8 pb-16">
        <Story />
      </main>
    ),
  ],
}
export default meta
type Story = StoryObj<typeof RuledSection>

const text = 'What the section holds.'

/** An intro, then subsections, and the next section after them. */
export const Full: Story = {
  render: () => (
    <>
      <RuledSection id="politics" title="Politics" action={<a href="#politics">View all</a>} intro={text}>
        <RuledSubsection title="Council">{text}</RuledSubsection>
        <RuledSubsection title="Elections">{text}</RuledSubsection>
      </RuledSection>
      <RuledSection id="events" title="Events" intro={text} />
    </>
  ),
}

/** Straight to the subsections. */
export const Without_Intro: Story = {
  name: 'Without intro',
  render: () => (
    <RuledSection id="politics" title="Politics">
      <RuledSubsection title="Council">{text}</RuledSubsection>
    </RuledSection>
  ),
}
