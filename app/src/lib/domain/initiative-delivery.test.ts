import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  getDeliveryVerdict,
  getAdministrationInOffice,
  getDeliveryStage,
  getDeliveryStanding,
  getDeliveryFigures,
  type InitiativeDeliveryInput,
} from './initiative-delivery.ts'

const TODAY = '2026-12-07'

function initiative(overrides: Partial<InitiativeDeliveryInput>): InitiativeDeliveryInput {
  return {
    status: 'in_progress',
    targetOn: null,
    endedOn: null,
    plannedCost: null,
    actualCost: null,
    ...overrides,
  }
}

test('open and before its target date is on time', () => {
  const verdict = getDeliveryVerdict(initiative({ targetOn: '2029-12-31' }), TODAY)
  assert.equal(verdict.timing, 'on_time')
})

test('open on its target date is still on time', () => {
  const verdict = getDeliveryVerdict(initiative({ targetOn: TODAY }), TODAY)
  assert.equal(verdict.timing, 'on_time')
})

test('open and past its target date is overdue', () => {
  const verdict = getDeliveryVerdict(initiative({ targetOn: '2025-12-31' }), TODAY)
  assert.equal(verdict.timing, 'overdue')
})

test('no known status and past its target date is not called overdue', () => {
  // Without a status nobody knows whether it was delivered, so no verdict.
  const verdict = getDeliveryVerdict(initiative({ status: null, targetOn: '2025-12-31' }), TODAY)
  assert.equal(verdict.timing, 'unknown')
})

test('no known status is still judged on cost', () => {
  const verdict = getDeliveryVerdict(
    initiative({ status: null, plannedCost: 100, actualCost: 150 }),
    TODAY
  )
  assert.equal(verdict.budget, 'over')
})

test('planned and past its target date is overdue', () => {
  const verdict = getDeliveryVerdict(
    initiative({ status: 'planned', targetOn: '2025-12-31' }),
    TODAY
  )
  assert.equal(verdict.timing, 'overdue')
})

test('delivered before its target date is on time', () => {
  const verdict = getDeliveryVerdict(
    initiative({ status: 'delivered', targetOn: '2025-12-31', endedOn: '2025-06-30' }),
    TODAY
  )
  assert.equal(verdict.timing, 'on_time')
})

test('delivered after its target date is late, even long ago', () => {
  const verdict = getDeliveryVerdict(
    initiative({ status: 'delivered', targetOn: '2015-04-30', endedOn: '2015-05-01' }),
    TODAY
  )
  assert.equal(verdict.timing, 'late')
})

test('delivered with no recorded end date has unknown timing', () => {
  const verdict = getDeliveryVerdict(
    initiative({ status: 'delivered', targetOn: '2025-12-31' }),
    TODAY
  )
  assert.equal(verdict.timing, 'unknown')
})

test('dropped has unknown timing, whatever its dates', () => {
  const verdict = getDeliveryVerdict(
    initiative({ status: 'dropped', targetOn: '2025-12-31', endedOn: '2024-01-01' }),
    TODAY
  )
  assert.equal(verdict.timing, 'unknown')
})

test('no target date gives unknown timing', () => {
  const verdict = getDeliveryVerdict(initiative({ targetOn: null }), TODAY)
  assert.equal(verdict.timing, 'unknown')
})

test('delivered at or under its planned cost is within budget', () => {
  const budget = (actualCost: number) =>
    getDeliveryVerdict(initiative({ status: 'delivered', plannedCost: 100, actualCost }), TODAY).budget
  assert.equal(budget(100), 'within')
  assert.equal(budget(80), 'within')
})

test('not delivered and under its planned cost has unknown budget, never within', () => {
  for (const status of ['announced', 'planned', 'in_progress', 'dropped', null] as const) {
    const verdict = getDeliveryVerdict(initiative({ status, plannedCost: 100, actualCost: 80 }), TODAY)
    assert.equal(verdict.budget, 'unknown', String(status))
  }
})

test('actual cost above the planned cost is over budget, delivered or still open', () => {
  for (const status of ['in_progress', 'delivered'] as const) {
    const verdict = getDeliveryVerdict(initiative({ status, plannedCost: 100, actualCost: 101 }), TODAY)
    assert.equal(verdict.budget, 'over', status)
  }
})

test('a missing planned or actual cost gives unknown budget', () => {
  assert.equal(getDeliveryVerdict(initiative({ plannedCost: 100 }), TODAY).budget, 'unknown')
  assert.equal(getDeliveryVerdict(initiative({ actualCost: 100 }), TODAY).budget, 'unknown')
})

test('a zero cost is a real figure, not a missing one', () => {
  const verdict = getDeliveryVerdict(initiative({ plannedCost: 0, actualCost: 5 }), TODAY)
  assert.equal(verdict.budget, 'over')
})

const ADMINISTRATIONS = [
  { id: 'current', termStart: '2021-10-18', termEnd: null },
  { id: 'previous', termStart: '2016-06-20', termEnd: '2021-10-18' },
  { id: 'older', termStart: '2011-06-01', termEnd: '2016-06-20' },
]

test('an end date inside a term is attributed to that administration', () => {
  assert.equal(getAdministrationInOffice(ADMINISTRATIONS, '2019-03-01')?.id, 'previous')
})

test('an initiative launched by one administration can end under its successor', () => {
  // Launched under "older", delivered in 2017: the successor delivered it.
  assert.equal(getAdministrationInOffice(ADMINISTRATIONS, '2017-01-15')?.id, 'previous')
})

test('an end date in an open-ended term is attributed to the current administration', () => {
  assert.equal(getAdministrationInOffice(ADMINISTRATIONS, '2026-01-01')?.id, 'current')
})

test('on a handover day the incoming administration is in office', () => {
  assert.equal(getAdministrationInOffice(ADMINISTRATIONS, '2021-10-18')?.id, 'current')
})

test('an end date before any tracked administration has none', () => {
  assert.equal(getAdministrationInOffice(ADMINISTRATIONS, '2005-01-01'), null)
})

test('no end date has no administration', () => {
  assert.equal(getAdministrationInOffice(ADMINISTRATIONS, null), null)
})

test('stage: each initiative goes in one list, or none', () => {
  const stage = (overrides: Partial<InitiativeDeliveryInput>) =>
    getDeliveryStage(initiative(overrides), TODAY)
  assert.equal(stage({ targetOn: '2025-12-31' }), 'overdue')
  assert.equal(stage({ targetOn: TODAY }), 'upcoming')
  assert.equal(stage({ status: 'planned', targetOn: '2034-03-31' }), 'upcoming')
  assert.equal(stage({}), 'under_way')
  assert.equal(stage({ status: 'planned' }), null)
  assert.equal(stage({ status: null }), null)
})

test('stage: delivered with no end date is over, not overdue', () => {
  assert.equal(
    getDeliveryStage(initiative({ status: 'delivered', targetOn: '2026-06-30' }), TODAY),
    'ended'
  )
})

test('stage: no known status and past its target date is in no list', () => {
  assert.equal(
    getDeliveryStage(initiative({ status: null, targetOn: '2025-12-31' }), TODAY),
    null
  )
})

test('standing: an open initiative past its deadline is overdue', () => {
  assert.equal(getDeliveryStanding(initiative({ targetOn: '2025-01-01' }), TODAY), 'overdue')
})

test('standing: delivered late is still delivered, and no status is under way', () => {
  assert.equal(
    getDeliveryStanding(initiative({ status: 'delivered', targetOn: '2020-01-01', endedOn: '2024-01-01' }), TODAY),
    'delivered'
  )
  assert.equal(getDeliveryStanding(initiative({ status: null, targetOn: '2020-01-01' }), TODAY), 'under_way')
  assert.equal(getDeliveryStanding(initiative({ status: 'dropped' }), TODAY), 'dropped')
})

test('figures count open, those with a deadline, overdue and delivered in the term', () => {
  const figures = getDeliveryFigures(
    [
      initiative({ status: 'planned' }),
      initiative({ status: 'in_progress', targetOn: '2025-06-30' }), // overdue
      initiative({ status: 'in_progress', targetOn: '2030-06-30' }),
      initiative({ status: 'delivered', targetOn: '2023-01-01', endedOn: '2022-12-01' }), // in term
      initiative({ status: 'delivered', targetOn: '2019-01-01', endedOn: '2020-03-01' }), // before the term
      initiative({ status: 'delivered', endedOn: '2024-05-01' }), // in term, no deadline
      initiative({ status: 'dropped', targetOn: '2020-01-01', endedOn: '2021-11-01' }),
      initiative({ status: null, targetOn: '2020-01-01' }),
    ],
    '2021-10-18',
    TODAY
  )
  assert.deepEqual(figures, { known: 7, open: 3, openWithDeadline: 2, overdue: 1, deliveredInTerm: 2 })
})

test('figures: without a term, deliveries in it are not counted', () => {
  assert.equal(getDeliveryFigures([initiative({ status: 'delivered', endedOn: '2024-05-01' })], null, TODAY).deliveredInTerm, null)
})
