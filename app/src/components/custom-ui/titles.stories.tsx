import type { Meta, StoryObj } from '@storybook/nextjs'
import { cn } from '@/lib/cn'
import { Breadcrumbs } from './breadcrumbs'
import { PageHeader, SectionL1, SectionL2, SectionL3 } from './section'

/** The breadcrumbs and every level of title, as a page stacks them. */
function Titles({ title, description, dark }: { title: string; description?: string; dark?: boolean }) {
  return (
    <div className={cn(dark && 'dark')}>
      <div className="min-h-screen bg-background text-foreground">
        <main className="container pt-8 pb-16">
          <Breadcrumbs
            items={[
              { label: 'Enti', href: '/entities' },
              { label: 'Comune di Milano', href: '/entities/comune-di-milano' },
              { label: 'Disposizioni', href: '/entities/comune-di-milano/provisions' },
              { label: title },
            ]}
          />
          <PageHeader title={title} description={description} />
          <SectionL1 title="Iniziative">
            <SectionL2 title="Prolungamento M4 a ovest">
              <SectionL3 title="Stato">
                <p className="text-sm">Pianificata</p>
              </SectionL3>
            </SectionL2>
          </SectionL1>
          <SectionL1 title="Fonti">
            <p className="text-sm">Nessuna fonte registrata</p>
          </SectionL1>
        </main>
      </div>
    </div>
  )
}

const meta: Meta<typeof Titles> = {
  title: 'Components/Custom UI/Breadcrumbs and titles',
  component: Titles,
  args: { title: 'Linea M4', description: 'Linea Linate-San Cristoforo di circa 15 km e 21 stazioni' },
}
export default meta
type Story = StoryObj<typeof Titles>

export const Light: Story = {}
export const Dark: Story = { args: { dark: true } }

/** The longest title of the snapshot, and no description. */
export const Long_Title: Story = {
  name: 'Long title',
  args: { title: 'Nullaosta per servizi di linea finalizzati e granturismo', description: undefined },
}
