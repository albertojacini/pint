// The question's frame: the lab-wide page, plus a switch between the fully
// described Entity the section is designed for, a larger one, what prod holds
// today, and an Entity with nothing.
import { createContext, useContext, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { LabFrame } from '../../frame'
import { datasets, type DatasetName, type Section } from './data'

const Dataset = createContext<Section>(datasets.Milano)

/** The dataset the frame's switch is on. */
export const useSection = () => useContext(Dataset)

export function SectionFrame({ children }: { children: ReactNode }) {
  const [name, setName] = useState<DatasetName>('Milano')
  return (
    <Dataset.Provider value={datasets[name]}>
      <div className="flex flex-wrap items-center gap-1 border-b bg-muted/40 px-4 py-1.5 text-xs text-muted-foreground">
        <span className="mr-1 font-mono uppercase tracking-wide">Data</span>
        {(Object.keys(datasets) as DatasetName[]).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setName(n)}
            className={cn('rounded px-2 py-0.5', n === name ? 'bg-foreground text-background' : 'hover:bg-muted')}
          >
            {n}
          </button>
        ))}
      </div>
      <LabFrame>{children}</LabFrame>
    </Dataset.Provider>
  )
}
