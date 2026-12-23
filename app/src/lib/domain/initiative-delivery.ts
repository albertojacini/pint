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
