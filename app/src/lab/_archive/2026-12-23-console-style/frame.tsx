// The question's frame: which page, which data and which theme every variant
// shows (a variant applies the theme itself). The choice is shared by the whole Storybook tab, so it survives going
// from one variant's story to another's, and all the variants of a compare
// story change together. Links between the three pages work.
import { useEffect, useRef, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react'
import { NextIntlClientProvider } from 'next-intl'
import { cn } from '@/lib/cn'
import messages from '../../../../messages/it.json'
import type { DatasetName } from './data'

export type PageName = 'Overview' | 'Provisions' | 'Provision'
export type Theme = 'Light' | 'Dark'
type View = { page: PageName; data: DatasetName; theme: Theme }

let view: View = { page: 'Overview', data: 'Full', theme: 'Light' }
const listeners = new Set<() => void>()
export const setView = (change: Partial<View>) => {
  view = { ...view, ...change }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
export const useView = () => useSyncExternalStore(subscribe, () => view, () => view)

const CHOICES = {
  page: ['Overview', 'Provisions', 'Provision'],
  data: ['Full', 'Empty'],
  theme: ['Light', 'Dark'],
} as const

/** Follows a link inside the prototype: to one of its pages, or to a section. Any other goes nowhere. */
function follow(e: MouseEvent<HTMLElement>) {
  const href = (e.target as Element).closest('a')?.getAttribute('href')
  if (!href) return
  e.preventDefault()
  if (href.startsWith('#')) return e.currentTarget.querySelector(href)?.scrollIntoView()
  if (/\/provisions\/[^/]+$/.test(href)) setView({ page: 'Provision' })
  else if (/\/provisions(\?|$)/.test(href)) setView({ page: 'Provisions' })
  else if (/\/entities\/[^/]+$/.test(href)) setView({ page: 'Overview' })
}

export function ConsoleFrame({ children }: { children: ReactNode }) {
  const current = useView()
  const ref = useRef<HTMLDivElement>(null)

  // A new page starts from its top.
  const shown = useRef(current.page)
  useEffect(() => {
    if (shown.current !== current.page) ref.current!.ownerDocument.defaultView!.scrollTo(0, 0)
    shown.current = current.page
  }, [current.page])

  return (
    <div ref={ref}>
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-b bg-white px-4 py-1.5 text-xs text-neutral-600">
        {(Object.keys(CHOICES) as Array<keyof typeof CHOICES>).map((key) => (
          <span key={key} className="flex gap-0.5">
            {CHOICES[key].map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={current[key] === value}
                onClick={() => setView({ [key]: value })}
                className={cn('rounded px-1.5 py-0.5', current[key] === value ? 'bg-neutral-800 text-white' : 'hover:bg-neutral-100')}
              >
                {value}
              </button>
            ))}
          </span>
        ))}
      </div>
      <NextIntlClientProvider locale="it" timeZone="Europe/Rome" messages={messages}>
        <div onClickCapture={follow}>
          {/* Remounted with its data, so filters start over. */}
          <div key={`${current.page} ${current.data}`}>{children}</div>
        </div>
      </NextIntlClientProvider>
    </div>
  )
}
