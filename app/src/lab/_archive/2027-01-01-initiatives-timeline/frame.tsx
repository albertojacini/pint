// The question's frame: Italian, as the page the question started from.
import type { ReactNode } from 'react'
import { NextIntlClientProvider } from 'next-intl'
import { LabFrame } from '../../frame'
import messages from '../../../../messages/it.json'

/** What the timeline of variant A says: the shipped one no longer does. */
const SHIPPED = {
  timelineByStart: "I progetti principali, all'avvio",
  timelineByEnd: "I progetti principali, alla fine o alla data prevista",
  timelineStart: "Avvio",
  timelineEnd: "Fine",
  timelineUnderWay: "in corso",
  timelineOverdue: "in ritardo",
  timelineToday: "Oggi",
  timelineOtherAreas: "Altre aree",
  timelineStarted: "avviato nel {year}",
  timelineDue: "previsto per il {year}",
  timelineDelivered: "completato nel {year}",
  timelineDropped: "abbandonato nel {year}",
}
const italian = { ...messages, initiatives: { ...messages.initiatives, ...SHIPPED } }

export function ItalianFrame({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="it" messages={italian} timeZone="UTC">
      <LabFrame>{children}</LabFrame>
    </NextIntlClientProvider>
  )
}
