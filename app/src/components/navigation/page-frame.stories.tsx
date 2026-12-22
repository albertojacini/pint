import type { Meta, StoryObj } from '@storybook/nextjs'
import { cn } from '@/lib/cn'
import { BottomNav } from './bottom-nav'
import { EarlyPreviewBanner } from './early-preview-banner'
import { Footer } from './footer'
import { Navbar } from './navbar'

/** What `app/[locale]/layout.tsx` puts around every page. */
function PageFrame({ dark }: { dark?: boolean }) {
  return (
    <div className={cn(dark && 'dark')}>
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <EarlyPreviewBanner />
        <main className="container min-h-[60vh] pt-8 pb-16 md:pb-8">The page.</main>
        <Footer />
        <BottomNav />
      </div>
    </div>
  )
}

const meta: Meta<typeof PageFrame> = {
  title: 'Components/Navigation/Page frame',
  component: PageFrame,
  parameters: { nextjs: { appDirectory: true, navigation: { pathname: '/search' } } },
}
export default meta
type Story = StoryObj<typeof PageFrame>

export const Light: Story = {}
export const Dark: Story = { args: { dark: true } }
