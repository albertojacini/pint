import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildTimeline, type TimelineChange, type TimelineRecord } from './timeline.ts'

const TODAY = '2026-12-07'

const ADMINISTRATIONS = [
  { id: 'current', name: 'Giunta 2021', termStart: '2021-10-18', termEnd: null },
  { id: 'previous', name: 'Giunta 2016', termStart: '2016-06-20', termEnd: '2021-10-18' },
]

const INITIATIVE: TimelineRecord = {
  kind: 'initiative',
  firstNamedOn: '2018-03-01',
  startedOn: '2022-05-01',
  targetOn: '2028-12-31',
  endedOn: null,
}

function change(overrides: Partial<TimelineChange>): TimelineChange {
  return {
    id: 'c',
    kind: 'step',
    date: '2020-01-01',
    planned: false,
    seen: false,
    description: null,
    field: null,
    oldValue: null,
    newValue: null,
    initiative: null,
    ...overrides,
  }
}

const build = (record: TimelineRecord, changes: TimelineChange[] = []) =>
  buildTimeline(record, changes, ADMINISTRATIONS, TODAY)

test('an initiative: its lifecycle dates and its Changes in order, what is coming marked as planned', () => {
  const points = build(INITIATIVE, [
    change({ id: 'postponed', kind: 'postponed', date: '2024-02-01', field: 'target_on', oldValue: '2026-06-30', newValue: '2028-12-31' }),
    change({ id: 'approved', date: '2019-09-09', description: 'Progetto approvato' }),
    change({ id: 'tests', date: '2027-10-01', planned: true, description: 'Collaudi' }),
  ])
  assert.deepEqual(
    points.map((p) => [p.day, p.kind, p.planned]),
    [
      ['2018-03-01', 'first_named', false],
      ['2019-09-09', 'step', false],
      ['2022-05-01', 'started', false],
      ['2024-02-01', 'postponed', false],
      ['2027-10-01', 'step', true],
      ['2028-12-31', 'target', true],
    ]
  )
})

test('a Change keeps what it says: description, values and the seen flag', () => {
  const [, point] = build({ kind: 'provision', startsOn: '2012-01-16', endsOn: null }, [
    change({ id: 'fare', kind: 'parameter', date: '2023-10-30', seen: true, description: 'Tariffa', field: 'fare', oldValue: '5', newValue: '7.5' }),
  ])
  assert.deepEqual(
    [point.id, point.seen, point.description, point.field, point.oldValue, point.newValue],
    ['fare', true, 'Tariffa', 'fare', '5', '7.5']
  )
})

test('a provision: its start and its end, planned while they are ahead', () => {
  const points = build({ kind: 'provision', startsOn: '2012-01-16', endsOn: '2030-01-01' })
  assert.deepEqual(
    points.map((p) => [p.kind, p.planned]),
    [['starts', false], ['ends', true]]
  )
})

test('a deadline is always something planned, passed or not', () => {
  const points = build({ ...INITIATIVE, targetOn: '2025-12-31' })
  assert.equal(points.find((p) => p.kind === 'target')!.planned, true)
})

test('each point has the Administration in office that day', () => {
  const administrations = Object.fromEntries(build(INITIATIVE).map((p) => [p.kind, p.administration?.name]))
  assert.equal(administrations.first_named, 'Giunta 2016')
  assert.equal(administrations.started, 'Giunta 2021')
})

test('a day to come has an Administration only within a term whose end is known', () => {
  // Nobody knows who will be in office in 2028: the current term has no end on record.
  assert.equal(build(INITIATIVE).at(-1)!.administration, null)
  const ending = [{ id: 'current', name: 'Giunta 2021', termStart: '2021-10-18', termEnd: '2029-06-01' }]
  assert.equal(buildTimeline(INITIATIVE, [], ending, TODAY).at(-1)!.administration?.id, 'current')
})

test('a day before any Administration on record has none', () => {
  const [first] = build({ ...INITIATIVE, firstNamedOn: '2009-01-01' })
  assert.equal(first.administration, null)
})

test('a record with no dates and no Changes has no points', () => {
  assert.deepEqual(build({ kind: 'provision', startsOn: null, endsOn: null }), [])
})

test('on one day, what opens the record comes first and what closes it last', () => {
  const day = '2022-05-01'
  const points = build({ kind: 'initiative', firstNamedOn: day, startedOn: day, targetOn: day, endedOn: day }, [change({ date: day })])
  assert.deepEqual(points.map((p) => p.kind), ['first_named', 'started', 'step', 'target', 'ended'])
})
