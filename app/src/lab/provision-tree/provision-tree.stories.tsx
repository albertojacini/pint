import type { Meta, StoryObj } from '@storybook/nextjs'
import { CompareDesktop, ComparePhone, variantStory, type LabVariant } from '../frame'
import { TreeFrame, useTree } from './frame'
import type { Tree } from './data'
import * as A from './a-outline'
import * as B from './b-area-cards'
import * as C from './c-columns'

const meta: Meta = { title: 'Lab/Provision tree' }
export default meta
type Story = StoryObj

// Each variant reads the dataset the frame's switch is on.
function On({ children }: { children: (tree: Tree) => React.ReactNode }) {
  return <>{children(useTree())}</>
}

const variants: LabVariant[] = [
  { id: 'A', name: 'Outline', idea: A.idea, render: () => <On>{(tree) => <A.TreeOutline tree={tree} />}</On> },
  { id: 'B', name: 'Area cards', idea: B.idea, render: () => <On>{(tree) => <B.TreeAreaCards tree={tree} />}</On> },
  { id: 'C', name: 'Columns', idea: C.idea, render: () => <On>{(tree) => <C.TreeColumns tree={tree} />}</On> },
]

export const A_Outline: Story = { name: 'A · Outline', ...variantStory(variants, 'A', TreeFrame) }
export const B_AreaCards: Story = { name: 'B · Area cards', ...variantStory(variants, 'B', TreeFrame) }
export const C_Columns: Story = { name: 'C · Columns', ...variantStory(variants, 'C', TreeFrame) }

export const Compare_Desktop: Story = {
  name: 'Compare · Desktop',
  render: () => <CompareDesktop variants={variants} Frame={TreeFrame} />,
}

export const Compare_Phone: Story = {
  name: 'Compare · Phone',
  render: () => <ComparePhone variants={variants} Frame={TreeFrame} />,
}
