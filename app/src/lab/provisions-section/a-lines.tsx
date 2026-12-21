export const idea =
  'One line per root Category: its name in a fixed column, then as many sub-areas as fit and "+N" for the rest. The lists are four narrow columns, name left and number right.'

import { useLayoutEffect, useRef, useState } from 'react'
import type { Area, List, Root, Section } from './data'
import { colorOf, Dot, Label, more, Name, Num, SectionHeading } from './shared'

function AreaItem({ area, first }: { area: Area; first: boolean }) {
  return (
    <span className="whitespace-nowrap">
      {!first && <span className="px-1.5 text-muted-foreground/50">·</span>}
      <Name>{area.title}</Name> <Num>{area.count.toLocaleString('en')}</Num>
    </span>
  )
}

/** The sub-areas on one line: those that fit, then how many are left. */
function Areas({ areas }: { areas: Area[] }) {
  const line = useRef<HTMLDivElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(areas.length)

  useLayoutEffect(() => {
    const fit = () => {
      const widths = Array.from(ruler.current!.children, (c) => c.getBoundingClientRect().width)
      const room = line.current!.clientWidth
      let used = 0
      let k = 0
      for (; k < widths.length; k++) {
        // Every item but the last must leave room for "+N".
        if (used + widths[k] + (k < widths.length - 1 ? 44 : 0) > room) break
        used += widths[k]
      }
      setShown(Math.max(k, 1))
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(line.current!)
    line.current!.ownerDocument.fonts.ready.then(fit)
    return () => observer.disconnect()
  }, [areas])

  return (
    <div ref={line} className="relative flex min-w-0 items-baseline overflow-hidden">
      <div ref={ruler} aria-hidden className="invisible absolute flex">
        {areas.map((a, i) => (
          <AreaItem key={a.key} area={a} first={i === 0} />
        ))}
      </div>
      {areas.slice(0, shown).map((a, i) => (
        <AreaItem key={a.key} area={a} first={i === 0} />
      ))}
      {shown < areas.length && <Num className="pl-2">{more(areas.length - shown)}</Num>}
    </div>
  )
}

function RootLine({ root }: { root: Root }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 border-b py-[3px] text-[13px] leading-4 md:grid-cols-[15rem_3rem_1fr]">
      <Name className="truncate font-semibold">
        <span style={{ color: root.total ? colorOf(root.key) : undefined }} className={root.total ? '' : 'font-normal text-muted-foreground'}>
          {root.title}
        </span>
      </Name>
      <Num className="text-right">{root.total ? root.total.toLocaleString('en') : '–'}</Num>
      <div className="col-span-2 min-w-0 md:col-span-1">{root.areas.length > 0 && <Areas areas={root.areas} />}</div>
    </div>
  )
}

function ListColumn({ list }: { list: List }) {
  return (
    <section className="min-w-0">
      <div className="mb-1 flex items-baseline justify-between border-b pb-1">
        <Label>{list.title}</Label>
        {list.more > 0 && <Num>{more(list.more)}</Num>}
      </div>
      {list.items.length === 0 && <p className="py-[3px] text-[13px] text-muted-foreground">Nothing yet</p>}
      {list.items.map((item) => (
        <div key={item.title} className="flex items-baseline gap-2 py-[3px] text-[13px] leading-4">
          <span className="-translate-y-px">
            <Dot root={item.root} />
          </span>
          <Name className="min-w-0 flex-1 truncate">{item.title}</Name>
          <Num hint={item.hint}>{item.value}</Num>
        </div>
      ))}
    </section>
  )
}

export function SectionLines({ section }: { section: Section }) {
  return (
    <div>
      <SectionHeading section={section} />
      <Label className="mb-1">By category</Label>
      <div className="border-t">
        {section.roots.map((root) => (
          <RootLine key={root.key} root={root} />
        ))}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-2 lg:grid-cols-4">
        {section.lists.map((list) => (
          <ListColumn key={list.key} list={list} />
        ))}
      </div>
    </div>
  )
}
