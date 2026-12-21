export const idea =
  'Everything is running text: the Category block is one paragraph where only the colored root names mark where a group starts, and each list is a line of names and numbers that wraps.'

import { Fragment } from 'react'
import type { List, Section } from './data'
import { AreaRun, colorOf, Dot, Label, more, Name, Num, SectionHeading } from './shared'

function InlineList({ list }: { list: List }) {
  return (
    <section className="min-w-0 text-[13px] leading-[22px]">
      <Label className="mb-0.5">{list.title}</Label>
      <p>
        {list.items.length === 0 && <span className="text-muted-foreground">Nothing yet</span>}
        {list.items.map((item) => (
          <Fragment key={item.title}>
            {/* The dot is the separator: no other mark between two items. */}
            <span className="mr-3 sm:whitespace-nowrap">
              <Dot root={item.root} /> <Name>{item.title}</Name> <Num hint={item.hint}>{item.value}</Num>
            </span>{' '}
          </Fragment>
        ))}
        {list.more > 0 && <Num>{more(list.more)}</Num>}
      </p>
    </section>
  )
}

export function SectionInline({ section }: { section: Section }) {
  return (
    <div>
      <SectionHeading section={section} />
      <Label className="mb-0.5">By category</Label>
      <p className="text-[13px] leading-[22px]">
        {section.roots.map((root) => (
          <Fragment key={root.key}>
            <AreaRun
              areas={root.areas}
              lead={
                <span className="whitespace-nowrap">
                  <Name className="font-semibold uppercase tracking-wide">
                    <span
                      style={{ color: root.total ? colorOf(root.key) : undefined }}
                      className={root.total ? '' : 'font-normal text-muted-foreground'}
                    >
                      {root.title}
                    </span>
                  </Name>{' '}
                  <Num>{root.total ? root.total.toLocaleString('en') : '–'}</Num>
                </span>
              }
            />
            {/* The only gap in the paragraph: where one root ends. */}
            <span className="inline-block w-5" />{' '}
          </Fragment>
        ))}
      </p>
      <div className="mt-5 grid grid-cols-1 gap-x-10 gap-y-4 md:grid-cols-2">
        {section.lists.map((list) => (
          <InlineList key={list.key} list={list} />
        ))}
      </div>
    </div>
  )
}
