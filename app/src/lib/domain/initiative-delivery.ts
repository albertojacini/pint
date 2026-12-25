// Delivery verdict: how an initiative is doing against what was promised.
//
// "Late" and "over budget" are never stored. They are a variance between what
// was promised at launch (target date, planned cost) and what happened (actual
// end date, actual cost), so they are computed here, in one place, for every
// page that shows an initiative.
//
// Dates are ISO 'YYYY-MM-DD' strings, which compare correctly as text.
// This file has no imports so it can run under `node --test` as is.

export type InitiativeDeliveryInput = {
  // Null when no Document read states it.
  status: 'announced' | 'planned' | 'in_progress' | 'delivered' | 'dropped' | null
  // Target end date promised at launch. Never overwritten: a later delay is a
  // change on the initiative.
  targetOn: string | null
  // Actual end date: the day it was delivered or dropped.
  endedOn: string | null
  // The owning entity's share only.
  plannedCost: number | null
  actualCost: number | null
}

export type DeliveryTiming = 'on_time' | 'late' | 'unknown'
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
  // called late either.
  if (status === null || status === 'dropped' || !targetOn) return 'unknown'
  if (status === 'delivered') {
    if (!endedOn) return 'unknown'
    return endedOn <= targetOn ? 'on_time' : 'late'
  }
  // Still open: late as soon as the promised date has passed.
  return today <= targetOn ? 'on_time' : 'late'
}

function getBudget(initiative: InitiativeDeliveryInput): DeliveryBudget {
  const { plannedCost, actualCost } = initiative
  // Without both figures there is nothing to compare. An open initiative has
  // an actual cost only once spending to date is known.
  if (plannedCost === null || actualCost === null) return 'unknown'
  return actualCost <= plannedCost ? 'within' : 'over'
}

// Which of the overview's lists an initiative goes in; null for none, when
// there is nothing dated or under way to say about it yet.
export type DeliveryStage = 'late' | 'upcoming' | 'under_way' | 'ended'

export function getDeliveryStage(
  initiative: InitiativeDeliveryInput,
  today: string
): DeliveryStage | null {
  const { status, targetOn, endedOn } = initiative
  // Delivered or dropped is over, even when no end date is recorded.
  if (status === 'delivered' || status === 'dropped' || endedOn) return 'ended'
  if (getTiming(initiative, today) === 'late') return 'late'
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
  return getTiming(initiative, today) === 'late' ? 'overdue' : 'under_way'
}

// The overview's headline numbers for an entity's initiatives.
export type DeliveryFigures = {
  /** With a status at all: 0 means nothing can be said yet. */
  known: number
  /** Announced, planned or in progress. */
  open: number
  /** Of the open ones, past their promised date. */
  late: number
  /** Delivered since termStart; null when no term was given. */
  deliveredInTerm: number | null
  /** Delivered with both dates known, or open and late: what was due so far. */
  due: number
  /** Of those, delivered by the promised date. */
  onTime: number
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
    late: 0,
    deliveredInTerm: termStart === null ? null : 0,
    due: 0,
    onTime: 0,
  }
  for (const initiative of initiatives) {
    const { status, endedOn } = initiative
    if (status === null) continue
    figures.known++
    const timing = getTiming(initiative, today)
    if (status === 'delivered') {
      if (termStart !== null && endedOn && endedOn >= termStart) figures.deliveredInTerm!++
      if (timing !== 'unknown') figures.due++
      if (timing === 'on_time') figures.onTime++
    } else if (status !== 'dropped') {
      figures.open++
      if (timing === 'late') {
        figures.late++
        figures.due++
      }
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
