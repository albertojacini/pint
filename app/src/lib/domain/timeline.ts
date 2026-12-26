// A record's timeline: its lifecycle dates and its Changes (GLOSSARY.md),
// put together here and nowhere else, so every page shows the same one.
//
// Dates are ISO 'YYYY-MM-DD' strings, which compare correctly as text.

import { getAdministrationInOffice, type AdministrationTerm } from './initiative-delivery.ts'
import type { ChangeKind } from './government.ts'

// The dates the record itself holds. A Change never repeats one.
export type LifecycleKind = 'first_named' | 'started' | 'target' | 'ended' | 'starts' | 'ends'

export type TimelineRecord =
  | {
      kind: 'initiative'
      firstNamedOn: string | null
      startedOn: string | null
      targetOn: string | null
      endedOn: string | null
    }
  | { kind: 'provision'; startsOn: string | null; endsOn: string | null }

export type TimelineChange = {
  id: string
  kind: ChangeKind
  date: string
  // Announced for that day, not known to have happened
  planned: boolean
  // The date is the day Pint saw it, not the day it happened
  seen: boolean
  description: string | null
  field: string | null
  oldValue: string | null
  newValue: string | null
  // The title of the initiative that produced it
  initiative: string | null
}

export type TimelinePoint = Omit<TimelineChange, 'kind' | 'date'> & {
  kind: LifecycleKind | ChangeKind
  day: string
  // In office that day; null when none on record was, or nobody can know yet
  administration: { id: string; name: string } | null
}

export type NamedTerm = AdministrationTerm & { name: string }

// administrations: those of the record's entity. today: ISO date, passed in so
// the result does not depend on the clock.
export function buildTimeline(
  record: TimelineRecord,
  changes: TimelineChange[],
  administrations: NamedTerm[],
  today: string
): TimelinePoint[] {
  // On one day the points keep this order: what opens the record, its
  // Changes, what closes it (the sort is stable).
  const points = [
    ...(record.kind === 'initiative'
      ? [lifecycle('first_named', record.firstNamedOn, today), lifecycle('started', record.startedOn, today)]
      : [lifecycle('starts', record.startsOn, today)]),
    ...changes.map(({ date, ...change }) => ({ ...change, day: date })),
    ...(record.kind === 'initiative'
      ? [lifecycle('target', record.targetOn, today), lifecycle('ended', record.endedOn, today)]
      : [lifecycle('ends', record.endsOn, today)]),
  ]
  return points
    .filter((point) => point !== null)
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
    .map((point) => ({ ...point, administration: inOffice(administrations, point.day, today) }))
}

function lifecycle(kind: LifecycleKind, day: string | null, today: string) {
  if (!day) return null
  return {
    id: kind,
    kind,
    day,
    // A deadline is a commitment, never something that happened.
    planned: kind === 'target' || day > today,
    seen: false,
    description: null,
    field: null,
    oldValue: null,
    newValue: null,
    initiative: null,
  }
}

function inOffice(administrations: NamedTerm[], day: string, today: string) {
  const term = getAdministrationInOffice(administrations, day)
  // A term with no end on record says nothing about the days to come.
  if (!term || (day > today && term.termEnd === null)) return null
  return { id: term.id, name: term.name }
}

// --- An Entity's records around today ---

export type RecordPoints = {
  title: string
  relevance: number | null
  // Ended, delivered or dropped: nothing more is coming for it
  over: boolean
  points: TimelinePoint[]
}

export type RecordPoint<R> = { record: R; point: TimelinePoint }

// The points of several records' timelines within some days of today: what
// happened lately, latest first, and what is planned or due, soonest first.
// On one day the most relevant record comes first, those not judged last.
export function selectAround<R extends RecordPoints>(
  records: R[],
  today: string,
  days: number
): { recent: RecordPoint<R>[]; coming: RecordPoint<R>[] } {
  const from = addDays(today, -days)
  const to = addDays(today, days)
  const all = records.flatMap((record) => record.points.map((point) => ({ record, point })))
  const byRelevance = (a: RecordPoint<R>, b: RecordPoint<R>) =>
    (b.record.relevance ?? 0) - (a.record.relevance ?? 0) || a.record.title.localeCompare(b.record.title)
  return {
    recent: all
      .filter(({ point }) => !point.planned && point.day >= from && point.day <= today)
      .sort((a, b) => b.point.day.localeCompare(a.point.day) || byRelevance(a, b)),
    coming: all
      .filter(({ record, point }) => point.planned && !record.over && point.day >= today && point.day <= to)
      .sort((a, b) => a.point.day.localeCompare(b.point.day) || byRelevance(a, b)),
  }
}

function addDays(day: string, days: number): string {
  return new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10)
}
