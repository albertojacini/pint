// Delivery verdict: how an initiative is doing against its commitment.
//
// "Overdue", "late" and "over budget" are never stored. They are a variance
// between what the entity is committed to today (target date, planned cost) and
// what happened (actual end date, actual cost), so they are computed here, in
// one place, for every page that shows an initiative.
//
// Dates are ISO 'YYYY-MM-DD' strings, which compare correctly as text.
// This file has no imports so it can run under `node --test` as is.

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

// overdue: still open past its deadline; late: delivered after it. on_time:
// delivered by it, or open and not past it yet.
export type DeliveryTiming = 'on_time' | 'overdue' | 'late' | 'unknown'
export type DeliveryBudget = 'within' | 'over' | 'unknown'

export type DeliveryVerdict = {
  timing: DeliveryTiming
  budget: DeliveryBudget
}

// today: ISO date, passed in so the result does not depend on the clock.
export function getDeliveryVerdict(
  initiative: InitiativeDeliveryInput,
  today: string
): DeliveryVerdict {
  return { timing: getTiming(initiative, today), budget: getBudget(initiative) }
}

function getTiming(initiative: InitiativeDeliveryInput, today: string): DeliveryTiming {
  const { status, targetOn, endedOn } = initiative
  // A dropped initiative was never delivered, so it is neither on time nor late.
  // Without a status nobody knows whether it was delivered, so it is not
  // called overdue either.
  if (status === null || status === 'dropped' || !targetOn) return 'unknown'
  if (status === 'delivered') {
    if (!endedOn) return 'unknown'
    return endedOn <= targetOn ? 'on_time' : 'late'
  }
  // Still open: overdue as soon as the deadline has passed.
  return today <= targetOn ? 'on_time' : 'overdue'
}

function getBudget(initiative: InitiativeDeliveryInput): DeliveryBudget {
  const { status, plannedCost, actualCost } = initiative
  // Without both figures there is nothing to compare. While an initiative is
  // open its actual cost is the spending to date.
  if (plannedCost === null || actualCost === null) return 'unknown'
  if (actualCost > plannedCost) return 'over'
  // Having spent little so far says nothing: only a delivered initiative has
  // stayed within its budget.
  return status === 'delivered' ? 'within' : 'unknown'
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
  if (getTiming(initiative, today) === 'overdue') return 'overdue'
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
  return getTiming(initiative, today) === 'overdue' ? 'overdue' : 'under_way'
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
      if (getTiming(initiative, today) === 'overdue') figures.overdue++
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
