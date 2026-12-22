export const idea =
  'Every root Category starts its own line and its sub-areas wrap beneath it, so nothing hides behind "+N". The lists are halves of the page, each with its items in two columns and the number right after the name.'

import type { List, Root, Section } from './data'
import { AreaRun, colorOf, Dot, Label, more, Name, Num, SectionHeading } from './shared'

function RootBlock({ root }: { root: Root }) {
  return (
    // Wrapped lines hang under the first sub-area, not under the root's name.
    <p className="py-[3px] pl-4 -indent-4 text-[13px] leading-5">
      <AreaRun
        areas={root.areas}
        lead={
          <span className="whitespace-nowrap">
            <Name className="font-semibold">
              <span style={{ color: root.total ? colorOf(root.key) : undefined }} className={root.total ? '' : 'font-normal text-muted-foreground'}>
                {root.title}
              </span>
            </Name>{' '}
            <Num className="mr-1">{root.total ? root.total.toLocaleString('en') : '–'}</Num>
          </span>
        }
      />
    </p>
  )
}

function ListHalf({ list }: { list: List }) {
  return (
    <section className="min-w-0">
      <div className="mb-1 flex items-baseline gap-2">
        <Label>{list.title}</Label>
        {list.more > 0 && <Num>{more(list.more)}</Num>}
      </div>
      {list.items.length === 0 && <p className="text-[13px] text-muted-foreground">Nothing yet</p>}
      <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        {list.items.map((item) => (
          <div key={item.title} className="flex min-w-0 items-baseline gap-1.5 py-[3px] text-[13px] leading-4">
            <span className="-translate-y-px">
              <Dot root={item.root} />
            </span>
            <Name className="min-w-0 truncate">{item.title}</Name>
            <Num hint={item.hint} className="shrink-0">
              {item.value}
            </Num>
          </div>
        ))}
      </div>
    </section>
  )
}

export function SectionWrappedLines({ section }: { section: Section }) {
  return (
    <div>
      <SectionHeading section={section} />
      <Label className="mb-1">By category</Label>
      <div>
        {section.roots.map((root) => (
          <RootBlock key={root.key} root={root} />
        ))}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-x-10 gap-y-5 md:grid-cols-2">
        {section.lists.map((list) => (
          <ListHalf key={list.key} list={list} />
        ))}
      </div>
    </div>
  )
}
