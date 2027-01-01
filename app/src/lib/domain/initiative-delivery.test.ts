import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  getDeliveryVerdict,
  getAdministrationInOffice,
  getDeliveryStage,
  getDeliveryStanding,
  getDeliveryFigures,
  getExtents,
  type DeliveryChange,
  type ExtentFigure,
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
  const verdict = getDeliveryVerdict(initiative({ targetOn: '2029-12-31' }), [], [], TODAY)
  assert.equal(verdict.timing, 'on_time')
})

test('open on its target date is still on time', () => {
  const verdict = getDeliveryVerdict(initiative({ targetOn: TODAY }), [], [], TODAY)
  assert.equal(verdict.timing, 'on_time')
})

test('open and past its target date is overdue', () => {
  const verdict = getDeliveryVerdict(initiative({ targetOn: '2025-12-31' }), [], [], TODAY)
  assert.equal(verdict.timing, 'overdue')
})

test('no known status and past its target date is not called overdue', () => {
  // Without a status nobody knows whether it was delivered, so no verdict.
  const verdict = getDeliveryVerdict(initiative({ status: null, targetOn: '2025-12-31' }), [], [], TODAY)
  assert.equal(verdict.timing, 'unknown')
})

test('no known status is still judged on cost', () => {
  const verdict = getDeliveryVerdict(
    initiative({ status: null, plannedCost: 100, actualCost: 150 }),
    [],
    [], TODAY
  )
  assert.equal(verdict.budget, 'over')
})

test('planned and past its target date is overdue', () => {
  const verdict = getDeliveryVerdict(
    initiative({ status: 'planned', targetOn: '2025-12-31' }),
    [],
    [], TODAY
  )
  assert.equal(verdict.timing, 'overdue')
})

test('delivered before its target date is on time', () => {
  const verdict = getDeliveryVerdict(
    initiative({ status: 'delivered', targetOn: '2025-12-31', endedOn: '2025-06-30' }),
    [],
    [], TODAY
  )
  assert.equal(verdict.timing, 'on_time')
})

test('delivered after its target date is late, even long ago', () => {
  const verdict = getDeliveryVerdict(
    initiative({ status: 'delivered', targetOn: '2015-04-30', endedOn: '2015-05-01' }),
    [],
    [], TODAY
  )
  assert.equal(verdict.timing, 'late')
})

test('delivered with no recorded end date has unknown timing', () => {
  const verdict = getDeliveryVerdict(
    initiative({ status: 'delivered', targetOn: '2025-12-31' }),
    [],
    [], TODAY
  )
  assert.equal(verdict.timing, 'unknown')
})

test('dropped has unknown timing, whatever its dates', () => {
  const verdict = getDeliveryVerdict(
    initiative({ status: 'dropped', targetOn: '2025-12-31', endedOn: '2024-01-01' }),
    [],
    [], TODAY
  )
  assert.equal(verdict.timing, 'unknown')
})

test('no target date gives unknown timing', () => {
  const verdict = getDeliveryVerdict(initiative({ targetOn: null }), [], [], TODAY)
  assert.equal(verdict.timing, 'unknown')
})

test('delivered at or under its planned cost is within budget', () => {
  const budget = (actualCost: number) =>
    getDeliveryVerdict(initiative({ status: 'delivered', plannedCost: 100, actualCost }), [], [], TODAY).budget
  assert.equal(budget(100), 'within')
  assert.equal(budget(80), 'within')
})

test('not delivered and under its planned cost has unknown budget, never within', () => {
  for (const status of ['announced', 'planned', 'in_progress', 'dropped', null] as const) {
    const verdict = getDeliveryVerdict(initiative({ status, plannedCost: 100, actualCost: 80 }), [], [], TODAY)
    assert.equal(verdict.budget, 'unknown', String(status))
  }
})

test('actual cost above the planned cost is over budget, delivered or still open', () => {
  for (const status of ['in_progress', 'delivered'] as const) {
    const verdict = getDeliveryVerdict(initiative({ status, plannedCost: 100, actualCost: 101 }), [], [], TODAY)
    assert.equal(verdict.budget, 'over', status)
  }
})

test('a missing planned or actual cost gives unknown budget', () => {
  assert.equal(getDeliveryVerdict(initiative({ plannedCost: 100 }), [], [], TODAY).budget, 'unknown')
  assert.equal(getDeliveryVerdict(initiative({ actualCost: 100 }), [], [], TODAY).budget, 'unknown')
})

test('a zero cost is a real figure, not a missing one', () => {
  const verdict = getDeliveryVerdict(initiative({ plannedCost: 0, actualCost: 5 }), [], [], TODAY)
  assert.equal(verdict.budget, 'over')
})

const postponed = (date: string, oldValue: string | null, newValue: string | null = null): DeliveryChange => ({
  kind: 'postponed',
  field: 'target_on',
  date,
  oldValue,
  newValue,
})
const cost = (date: string, oldValue: string): DeliveryChange => ({ kind: 'cost', field: 'planned_cost', date, oldValue, newValue: null })

test('with no postponement the first known deadline is the target date, never moved', () => {
  const step: DeliveryChange = { kind: 'step', field: null, date: '2024-01-01', oldValue: null, newValue: null }
  const verdict = getDeliveryVerdict(initiative({ targetOn: '2029-12-31' }), [step], [], TODAY)
  assert.deepEqual([verdict.firstDeadline, verdict.moves], ['2029-12-31', 0])
})

test('with no deadline at all there is no first known one', () => {
  const verdict = getDeliveryVerdict(initiative({}), [], [], TODAY)
  assert.deepEqual([verdict.firstDeadline, verdict.moves], [null, 0])
})

test('with postponements the first known deadline is what the oldest one replaced, and each is a move', () => {
  const changes = [postponed('2026-01-10', '2027-06-30'), postponed('2023-05-01', '2025-12-31')]
  const verdict = getDeliveryVerdict(initiative({ targetOn: '2029-12-31' }), changes, [], TODAY)
  assert.deepEqual([verdict.firstDeadline, verdict.moves], ['2025-12-31', 2])
})

test('a deadline first brought forward and then postponed: the first known one is still the oldest', () => {
  const changes = [postponed('2022-01-01', '2028-12-31'), postponed('2023-01-01', '2027-12-31')]
  const verdict = getDeliveryVerdict(initiative({ targetOn: '2029-12-31' }), changes, [], TODAY)
  assert.equal(verdict.firstDeadline, '2028-12-31')
})

test('a move dated late, by the day Pint saw it, is still the first when the others follow from it', () => {
  const changes = [
    postponed('2026-12-01', '2026-06-30', '2028-12-31'),
    postponed('2026-12-10', '2024-12-31', '2026-06-30'), // seen after the next one was dated
  ]
  const verdict = getDeliveryVerdict(initiative({ targetOn: '2028-12-31' }), changes, [], TODAY)
  assert.equal(verdict.firstDeadline, '2024-12-31')
})

test('a deadline moved and moved back: the first known one is the oldest', () => {
  const changes = [postponed('2024-01-01', '2026-12-31', '2025-12-31'), postponed('2023-01-01', '2025-12-31', '2026-12-31')]
  const verdict = getDeliveryVerdict(initiative({ targetOn: '2025-12-31' }), changes, [], TODAY)
  assert.equal(verdict.firstDeadline, '2025-12-31')
})

test('a postponement whose old deadline is not known is a move all the same', () => {
  const verdict = getDeliveryVerdict(initiative({ targetOn: '2029-12-31' }), [postponed('2023-01-01', null)], [], TODAY)
  assert.deepEqual([verdict.firstDeadline, verdict.moves], ['2029-12-31', 1])
})

test('delivered after the first known deadline is late, even within the last one', () => {
  const changes = [postponed('2023-01-01', '2024-06-30')]
  const delivered = initiative({ status: 'delivered', targetOn: '2026-06-30', endedOn: '2026-05-01' })
  assert.equal(getDeliveryVerdict(delivered, changes, [], TODAY).timing, 'late')
})

test('open and postponed is overdue against the current deadline only', () => {
  const changes = [postponed('2023-01-01', '2024-06-30')]
  assert.equal(getDeliveryVerdict(initiative({ targetOn: '2029-12-31' }), changes, [], TODAY).timing, 'on_time')
  assert.equal(getDeliveryVerdict(initiative({ targetOn: '2025-12-31' }), changes, [], TODAY).timing, 'overdue')
})

test('open with its planned cost raised is over its first known cost, whatever it spent', () => {
  const changes = [cost('2025-01-01', '120'), cost('2023-01-01', '100')]
  assert.equal(getDeliveryVerdict(initiative({ plannedCost: 150 }), changes, [], TODAY).budget, 'over')
  assert.equal(getDeliveryVerdict(initiative({ plannedCost: 110, actualCost: 10 }), changes, [], TODAY).budget, 'over')
})

test('a planned cost lowered below the first known one is not over', () => {
  const changes = [cost('2023-01-01', '100')]
  assert.equal(getDeliveryVerdict(initiative({ plannedCost: 80 }), changes, [], TODAY).budget, 'unknown')
  const delivered = initiative({ status: 'delivered', plannedCost: 80, actualCost: 80 })
  assert.equal(getDeliveryVerdict(delivered, changes, [], TODAY).budget, 'within')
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

test('stage: an end day still to come is not over yet', () => {
  assert.equal(getDeliveryStage(initiative({ endedOn: '2027-01-31' }), TODAY), 'under_way')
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

test('standing: delivered late is still delivered, and no status is unknown', () => {
  assert.equal(
    getDeliveryStanding(initiative({ status: 'delivered', targetOn: '2020-01-01', endedOn: '2024-01-01' }), TODAY),
    'delivered'
  )
  assert.equal(getDeliveryStanding(initiative({ status: null, targetOn: '2020-01-01' }), TODAY), 'unknown')
  assert.equal(getDeliveryStanding(initiative({ status: 'dropped' }), TODAY), 'dropped')
})

test('standing: one not begun is planned, not under way, until its deadline passes', () => {
  assert.equal(getDeliveryStanding(initiative({ status: 'in_progress', targetOn: null }), TODAY), 'under_way')
  assert.equal(getDeliveryStanding(initiative({ status: 'planned', targetOn: null }), TODAY), 'planned')
  assert.equal(getDeliveryStanding(initiative({ status: 'announced', targetOn: '2099-01-01' }), TODAY), 'planned')
  assert.equal(getDeliveryStanding(initiative({ status: 'planned', targetOn: '2020-01-01' }), TODAY), 'overdue')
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

// --- Scope ---

const stations = (standing: ExtentFigure['standing'], value: number, day: string | null, label = 'Stazioni'): ExtentFigure => ({
  label,
  standing,
  value,
  day,
})
const scopeOf = (status: InitiativeDeliveryInput['status'], figures: ExtentFigure[]) =>
  getDeliveryVerdict(initiative({ status }), [], figures, TODAY).scope

test('delivered with what was promised or more, its scope is full', () => {
  assert.equal(scopeOf('delivered', [stations('intended', 21, '2024-12-31'), stations('observed', 21, '2024-10-12')]), 'full')
  assert.equal(scopeOf('delivered', [stations('intended', 21, null), stations('observed', 23, '2024-10-12')]), 'full')
})

test('delivered with less than was promised, its scope is reduced', () => {
  assert.equal(scopeOf('delivered', [stations('observed', 19, '2024-10-12'), stations('intended', 21, '2024-12-31')]), 'reduced')
})

test('a later promise below the first one is a reduced scope before delivery', () => {
  assert.equal(scopeOf('in_progress', [stations('intended', 19, '2026-12-31'), stations('intended', 21, '2024-12-31')]), 'reduced')
  // One with no day comes before those that have one.
  assert.equal(scopeOf('in_progress', [stations('intended', 19, '2026-12-31'), stations('intended', 21, null)]), 'reduced')
})

test('a cut in what is promised stays a cut when delivery meets the lower promise, not when it meets the first', () => {
  const promises = [stations('intended', 21, '2024-12-31'), stations('intended', 19, '2026-06-30')]
  assert.equal(scopeOf('delivered', [...promises, stations('observed', 19, '2026-06-30')]), 'reduced')
  assert.equal(scopeOf('delivered', [...promises, stations('observed', 21, '2026-06-30')]), 'full')
})

test('while it is open, less than was promised is only how far it has come', () => {
  assert.equal(scopeOf('in_progress', [stations('intended', 21, '2027-12-31'), stations('observed', 8, '2026-01-01')]), 'unknown')
  assert.equal(scopeOf('in_progress', [stations('intended', 21, '2027-12-31'), stations('observed', 21, '2026-01-01')]), 'full')
})

test('delivered, a count from before the end says nothing of a cut', () => {
  const scope = (day: string) =>
    getDeliveryVerdict(initiative({ status: 'delivered', endedOn: '2024-10-12' }), [], [stations('intended', 21, '2024-12-31'), stations('observed', 8, day)], TODAY).scope
  assert.equal(scope('2022-11-26'), 'unknown')
  assert.equal(scope('2024-10-12'), 'reduced')
})

test('with nothing to pair, the scope is unknown', () => {
  assert.equal(scopeOf('delivered', []), 'unknown')
  assert.equal(scopeOf('delivered', [stations('observed', 21, '2024-10-12')]), 'unknown')
  assert.equal(scopeOf('delivered', [stations('intended', 21, '2024-12-31')]), 'unknown')
  assert.equal(scopeOf('delivered', [stations('intended', 21, null), stations('observed', 15, '2024-10-12', 'Chilometri')]), 'unknown')
})

test('one label cut is a reduced scope, whatever the others say', () => {
  const figures = [
    stations('intended', 21, null),
    stations('observed', 21, '2024-10-12'),
    stations('intended', 15, null, 'Chilometri'),
    stations('observed', 12, '2024-10-12', 'Chilometri'),
  ]
  assert.equal(scopeOf('delivered', figures), 'reduced')
})

test('the extents pair the first promise of a label with the last one and the latest observed', () => {
  const [first, last] = [stations('intended', 21, '2024-12-31'), stations('intended', 19, '2026-06-30')]
  const [early, late] = [stations('observed', 8, '2023-01-01'), stations('observed', 19, '2026-06-30')]
  const km = stations('intended', 15, null, 'Chilometri')
  assert.deepEqual(getExtents([late, last, km, first, early, stations('observed', 500, '2024-01-01', 'Alberi')], []), [
    { label: 'Stazioni', promised: first, revised: { value: 19, figure: last }, delivered: late },
    { label: 'Chilometri', promised: km, revised: null, delivered: null },
  ])
})

test('a promise lowered while it is open, told by a Change, is a reduced scope', () => {
  const homes = stations('intended', 3000, '2030-12-31', 'Case')
  const cut = (field: string, oldValue: string, newValue: string): DeliveryChange => ({ kind: 'parameter', field, date: '2026-03-01', oldValue, newValue })
  const scope = (change: DeliveryChange) =>
    getDeliveryVerdict(initiative({ targetOn: '2030-12-31' }), [change], [homes], TODAY).scope
  assert.equal(scope(cut('Case', '3000', '2000')), 'reduced')
  // Raised, of something not promised, or not told in numbers: no cut.
  assert.equal(scope(cut('Case', '3000', '3500')), 'unknown')
  assert.equal(scope(cut('Biglietto', '3000', '2000')), 'unknown')
  assert.equal(scope(cut('Case', 'tremila', 'duemila')), 'unknown')
})

test('the extents show the last number a promise was lowered to', () => {
  const homes = stations('intended', 3000, '2030-12-31', 'Case')
  const cut = (date: string, oldValue: string, newValue: string): DeliveryChange => ({ kind: 'parameter', field: 'Case', date, oldValue, newValue })
  assert.deepEqual(getExtents([homes], [cut('2026-03-01', '3000', '2000'), cut('2025-01-01', '3000', '2500')]), [
    { label: 'Case', promised: homes, revised: { value: 2000, figure: null }, delivered: null },
  ])
})
