// Delivery verdict: how an initiative is doing against its commitment.
//
// "Overdue", "late", "over budget" and "reduced" are never stored. They are a
// variance between what the entity committed to (target date and planned cost as
// they stand today, and as they first stood by its Changes; its intended
// Figures) and what happened (actual end date, actual cost, observed Figures),
// so they are computed here, in one place, for every page that shows an
// initiative.
//
// Dates are ISO 'YYYY-MM-DD' strings, which compare correctly as text.
// This file imports only types, so it can run under `node --test` as is.

import type { ChangeKind, FigureStanding } from './government.ts'

export type InitiativeDeliveryInput = {
  // Null when no Document read states it.
  status: 'announced' | 'planned' | 'in_progress' | 'delivered' | 'dropped' | null
  // The deadline the entity is committed to today: a postponement replaces it.
  targetOn: string | null
  // Actual end date: the day it was delivered or dropped.
  endedOn: string | null
  // The owning entity's share only: committed today, and spent.
  plannedCost: number | null
  actualCost: number | null
}

// What the verdict reads of an initiative's Changes, in any order.
export type DeliveryChange = {
  kind: ChangeKind
  date: string
  // What moved: of a promise lowered (parameter), the label of its Figure
  field: string | null
  // The deadline (postponed), the planned cost (cost) or the number promised
  // (parameter) it replaced, and the one it set.
  oldValue: string | null
  newValue: string | null
}

// What the verdict reads of an initiative's Figures, in any order.
export type ExtentFigure = {
  label: string
  value: number
  standing: FigureStanding
  // Due (intended, null when none is stated) or as of (observed)
  day: string | null
}

// overdue: still open past its current deadline; late: delivered after the
// first known one. on_time: delivered by that, or open and not past the
// current one yet.
export type DeliveryTiming = 'on_time' | 'overdue' | 'late' | 'unknown'
export type DeliveryBudget = 'within' | 'over' | 'unknown'
// full: what was first promised was reached; reduced: less was delivered, or is
// promised now.
export type DeliveryScope = 'full' | 'reduced' | 'unknown'

// How far a deadline has slipped.
export type DeliverySlip = {
  // The first deadline Pint knows of; null when there is none.
  firstDeadline: string | null
  // How many times it was moved.
  moves: number
}

export type DeliveryVerdict = DeliverySlip & {
  timing: DeliveryTiming
  budget: DeliveryBudget
  scope: DeliveryScope
}

// today: ISO date, passed in so the result does not depend on the clock.
export function getDeliveryVerdict(
  initiative: InitiativeDeliveryInput,
  changes: DeliveryChange[],
  figures: ExtentFigure[],
  today: string
): DeliveryVerdict {
  const slip = getDeliverySlip(initiative, changes)
  return {
    ...slip,
    timing:
      initiative.status === 'delivered'
        ? getDeliveredTiming(initiative.endedOn, slip.firstDeadline)
        : getOpenTiming(initiative, today),
    budget: getBudget(initiative, firstValue(changes, 'cost')),
    scope: getScope(initiative, getExtents(figures, changes)),
  }
}

export function getDeliverySlip(
  initiative: Pick<InitiativeDeliveryInput, 'targetOn'>,
  changes: DeliveryChange[]
): DeliverySlip {
  return {
    firstDeadline: firstValue(changes, 'postponed') ?? initiative.targetOn,
    moves: changes.filter((c) => c.kind === 'postponed').length,
  }
}

// The first value Pint knows of among the Changes of a kind: one that a Change
// replaced and none had set. A Change can be dated by the day Pint saw it, so
// dates only decide between several such values, or when a value came back.
function firstValue(changes: DeliveryChange[], kind: DeliveryChange['kind']): string | null {
  const moves = changes
    .filter((c) => c.kind === kind && c.oldValue !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
  const first = moves.find((c) => !moves.some((other) => other.newValue === c.oldValue)) ?? moves[0]
  return first?.oldValue ?? null
}

function getDeliveredTiming(endedOn: string | null, firstDeadline: string | null): DeliveryTiming {
  if (!endedOn || !firstDeadline) return 'unknown'
  return endedOn <= firstDeadline ? 'on_time' : 'late'
}

// Of an initiative not delivered.
function getOpenTiming(initiative: InitiativeDeliveryInput, today: string): DeliveryTiming {
  const { status, targetOn } = initiative
  // A dropped initiative was never delivered, so it is neither on time nor late.
  // Without a status nobody knows whether it was delivered, so it is not
  // called overdue either.
  if (status === null || status === 'dropped' || !targetOn) return 'unknown'
  // Still open: overdue as soon as the deadline has passed.
  return today <= targetOn ? 'on_time' : 'overdue'
}

function getBudget(initiative: InitiativeDeliveryInput, firstCost: string | null): DeliveryBudget {
  const { status, plannedCost, actualCost } = initiative
  // A commitment raised above the first known cost is an overrun already,
  // before the work ends.
  if (plannedCost !== null && firstCost !== null && plannedCost > Number(firstCost)) return 'over'
  // Without both figures there is nothing to compare. While an initiative is
  // open its actual cost is the spending to date.
  if (plannedCost === null || actualCost === null) return 'unknown'
  if (actualCost > plannedCost) return 'over'
  // Having spent little so far says nothing: only a delivered initiative has
  // stayed within its budget.
  return status === 'delivered' ? 'within' : 'unknown'
}

// What was promised in extent under one label, next to what came of it.
export type Extent<F extends ExtentFigure = ExtentFigure> = {
  label: string
  // The first promise
  promised: F
  // What is promised since, when it moved: the number, and the Figure that
  // says it, null when a Change lowered it
  revised: { value: number; figure: F | null } | null
  // The latest observed; null while there is none
  delivered: F | null
}

// The extents an initiative's intended Figures promise, one per label, in the
// order the labels come. Promises are ordered by the day they are due; one
// with no day comes first, as a first promise often states none. A promise
// lowered is a parameter Change named as the label; the last one counts, before
// any later Figure.
export function getExtents<F extends ExtentFigure>(figures: F[], changes: DeliveryChange[]): Extent<F>[] {
  const byDay = [...figures].sort((a, b) => (a.day ?? '').localeCompare(b.day ?? ''))
  return [...new Set(figures.map((f) => f.label))].flatMap((label) => {
    const intended = byDay.filter((f) => f.label === label && f.standing === 'intended')
    if (intended.length === 0) return []
    const cut = changes
      .filter((c) => c.kind === 'parameter' && c.field === label && Number(c.newValue ?? NaN) < Number(c.oldValue ?? NaN))
      .sort((a, b) => a.date.localeCompare(b.date))
      .at(-1)
    const later = intended.length > 1 ? intended.at(-1)! : null
    return {
      label,
      promised: intended[0],
      revised: cut ? { value: Number(cut.newValue), figure: null } : later && { value: later.value, figure: later },
      delivered: byDay.filter((f) => f.label === label && f.standing === 'observed').at(-1) ?? null,
    }
  })
}

// One label cut is enough for a reduced scope.
function getScope({ status, endedOn }: InitiativeDeliveryInput, extents: Extent[]): DeliveryScope {
  const scopes = extents.map(({ promised, revised, delivered }): DeliveryScope => {
    if (delivered && delivered.value >= promised.value) return 'full'
    // Less than promised, counted before the end, is only how far it had come.
    const counted = status === 'delivered' && delivered && !(endedOn && delivered.day && delivered.day < endedOn)
    if (counted) return 'reduced'
    return revised && revised.value < promised.value ? 'reduced' : 'unknown'
  })
  return scopes.includes('reduced') ? 'reduced' : scopes.includes('full') ? 'full' : 'unknown'
}

// Which of the overview's lists an initiative goes in; null for none, when
// there is nothing dated or under way to say about it yet.
export type DeliveryStage = 'overdue' | 'upcoming' | 'under_way' | 'ended'

export function getDeliveryStage(
  initiative: InitiativeDeliveryInput,
  today: string
): DeliveryStage | null {
  const { status, targetOn, endedOn } = initiative
  // Delivered or dropped is over, even when no end date is recorded.
  if (status === 'delivered' || status === 'dropped' || endedOn) return 'ended'
  if (getOpenTiming(initiative, today) === 'overdue') return 'overdue'
  if (targetOn && targetOn >= today) return 'upcoming'
  if (status === 'in_progress') return 'under_way'
  return null
}

// How an initiative stands today, in one word: what the overview's timeline
// draws its dot as. One with no status is taken as under way: it is on the
// timeline only because it has a start date.
export type DeliveryStanding = 'delivered' | 'dropped' | 'overdue' | 'under_way'

export function getDeliveryStanding(
  initiative: InitiativeDeliveryInput,
  today: string
): DeliveryStanding {
  if (initiative.status === 'delivered' || initiative.status === 'dropped') return initiative.status
  return getOpenTiming(initiative, today) === 'overdue' ? 'overdue' : 'under_way'
}

// The overview's headline numbers for an entity's initiatives: counts, each
// with what it is counted over, never a rate.
export type DeliveryFigures = {
  /** With a status at all: 0 means nothing can be said yet. */
  known: number
  /** Announced, planned or in progress. */
  open: number
  /** Of the open ones, those with a deadline: what `overdue` is counted over. */
  openWithDeadline: number
  /** Of those, past it. */
  overdue: number
  /** Delivered since termStart; null when no term was given. */
  deliveredInTerm: number | null
}

// termStart: the first day of the Administration in office, null when unknown.
export function getDeliveryFigures(
  initiatives: InitiativeDeliveryInput[],
  termStart: string | null,
  today: string
): DeliveryFigures {
  const figures: DeliveryFigures = {
    known: 0,
    open: 0,
    openWithDeadline: 0,
    overdue: 0,
    deliveredInTerm: termStart === null ? null : 0,
  }
  for (const initiative of initiatives) {
    const { status, targetOn, endedOn } = initiative
    if (status === null) continue
    figures.known++
    if (status === 'delivered') {
      if (termStart !== null && endedOn && endedOn >= termStart) figures.deliveredInTerm!++
    } else if (status !== 'dropped') {
      figures.open++
      if (targetOn) figures.openWithDeadline++
      if (getOpenTiming(initiative, today) === 'overdue') figures.overdue++
    }
  }
  return figures
}

export type AdministrationTerm = {
  id: string
  termStart: string
  termEnd: string | null // null = still in office
}

// The administration in office on the day an initiative ended, i.e. the one
// that delivered or dropped it. Derived from dates so there is no second link
// between initiatives and administrations to keep consistent.
// A term includes its first day and excludes its last day, so on a handover
// day the incoming administration is the one in office.
export function getAdministrationInOffice<T extends AdministrationTerm>(
  administrations: T[],
  on: string | null
): T | null {
  if (!on) return null
  return (
    administrations.find(
      (a) => a.termStart <= on && (a.termEnd === null || on < a.termEnd)
    ) ?? null
  )
}
