// The question's frame: the site's header above the page, no container (a
// layout decides its own width), and a switch between the three states of the
// data.
import { createContext, useContext, useState, type ReactNode } from 'react'
import { Globe, Menu, Moon, Search, Sun } from 'lucide-react'
import { cn } from '@/lib/cn'
import { datasets, type DatasetName, type EntityPage } from './data'

const Page = createContext<EntityPage>(datasets.Full)

/** The Entity the frame's switch is on. */
export const usePage = () => useContext(Page)

export type Theme = 'light' | 'dark'
const ThemeContext = createContext<{ theme: Theme; toggle?: () => void }>({ theme: 'dark' })

/** Dark wherever the frame has no switch (the compare stories). */
export const useTheme = () => useContext(ThemeContext)

/** The frame with the light/dark switch in its navbar, for the layouts that have both. */
export function ThemedEntityFrame({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('light')
  return (
    <ThemeContext.Provider value={{ theme, toggle: () => setTheme(theme === 'light' ? 'dark' : 'light') }}>
      <EntityFrame>{children}</EntityFrame>
    </ThemeContext.Provider>
  )
}

const HINTS: Record<DatasetName, string> = {
  Full: 'with example events and finances',
  Live: 'as on the site today',
  Empty: 'an Entity with nothing yet',
}

export function EntityFrame({ children }: { children: ReactNode }) {
  const [name, setName] = useState<DatasetName>('Full')
  const { theme, toggle } = useTheme()
  const dark = toggle && theme === 'dark'
  return (
    <Page.Provider value={datasets[name]}>
      <div className="flex flex-wrap items-center gap-1 border-b bg-muted/40 px-4 py-1.5 text-xs text-muted-foreground">
        <span className="mr-1">Data</span>
        {(Object.keys(datasets) as DatasetName[]).map((n) => (
          <button
            key={n}
            type="button"
            title={HINTS[n]}
            onClick={() => setName(n)}
            className={cn('rounded px-2 py-0.5', n === name ? 'bg-foreground text-background' : 'hover:bg-muted')}
          >
            {n}
          </button>
        ))}
        <span className="ml-1 hidden sm:inline">{HINTS[name]}</span>
      </div>
      <div className="bg-background text-foreground" style={{ fontFamily: '"Noto Sans", sans-serif' }}>
        {/* The navbar's look; the real one needs Supabase. */}
        <div className={cn('sticky top-0 z-50 border-b', dark ? 'border-[#333] bg-[#0f0f0f]' : 'border-gray-200 bg-white')}>
          <div className={cn('container flex h-14 items-center justify-between', dark ? 'text-[#c6c6c6]' : 'text-gray-600')}>
            <span className={cn('flex items-center gap-2 text-xl font-bold', dark ? 'text-[#f1f1f1]' : 'text-gray-900')}>
              <span className="h-8 w-8 rounded-full bg-gray-300" />
              Pint
            </span>
            <span className="flex items-center gap-5">
              {toggle && (
                <button type="button" onClick={toggle} aria-label={dark ? 'Passa al tema chiaro' : 'Passa al tema scuro'} className="p-1">
                  {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                </button>
              )}
              <Globe className="h-4 w-4" />
              <Search className="h-5 w-5" />
              <Menu className="h-6 w-6" />
            </span>
          </div>
        </div>
        {/* Remounted per dataset, so what is open or selected starts over. */}
        <div key={name}>{children}</div>
      </div>
    </Page.Provider>
  )
}
