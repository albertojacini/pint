import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildTimeline, selectAround, type TimelineChange, type TimelineRecord } from './timeline.ts'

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

// Seeded shapes: the M1 extension and its metro, Area C, a stadium.
const NO_DATES: TimelineRecord = { kind: 'initiative', firstNamedOn: null, startedOn: null, targetOn: null, endedOn: null }
const RECORDS = [
  {
    title: 'Prolungamento M1',
    relevance: 3,
    over: false,
    points: build({ ...NO_DATES, startedOn: '2026-10-01', targetOn: '2027-03-31' }, [
      change({ id: 'old', date: '2020-01-01' }),
      change({ id: 'postponed', kind: 'postponed', date: '2026-11-10' }),
    ]),
  },
  {
    title: 'Metropolitana',
    relevance: 4,
    over: false,
    points: build({ kind: 'provision', startsOn: '1964-11-01', endsOn: null }, [
      change({ id: 'fare', kind: 'parameter', date: '2026-11-10' }),
      change({ id: 'stations', kind: 'parameter', date: '2027-03-31', planned: true }),
      change({ id: 'far', kind: 'parameter', date: '2030-01-01', planned: true }),
    ]),
  },
  {
    title: 'Area C',
    relevance: null,
    over: false,
    points: build({ kind: 'provision', startsOn: null, endsOn: null }, [change({ id: 'hours', kind: 'parameter', date: '2026-11-10' })]),
  },
]
const told = (list: ReturnType<typeof selectAround<(typeof RECORDS)[number]>>['recent']) =>
  list.map(({ record, point }) => [point.day, record.title, point.id])

test('around today: what happened lately, latest first, then by relevance, those not judged last', () => {
  assert.deepEqual(told(selectAround(RECORDS, TODAY, 180).recent), [
    ['2026-11-10', 'Metropolitana', 'fare'],
    ['2026-11-10', 'Prolungamento M1', 'postponed'],
    ['2026-11-10', 'Area C', 'hours'],
    ['2026-10-01', 'Prolungamento M1', 'started'],
  ])
})

test('around today: what is planned and the current deadlines, soonest first, then by relevance', () => {
  assert.deepEqual(told(selectAround(RECORDS, TODAY, 180).coming), [
    ['2027-03-31', 'Metropolitana', 'stations'],
    ['2027-03-31', 'Prolungamento M1', 'target'],
  ])
})

test('around today: the first and the last day of the window are in it, and today is coming only when planned', () => {
  const records = [
    {
      title: 'Zone 30',
      relevance: 2,
      over: false,
      points: build({ kind: 'provision', startsOn: null, endsOn: null }, [
        change({ id: 'before', date: '2026-11-26' }),
        change({ id: 'first', date: '2026-11-27' }),
        change({ id: 'today', date: TODAY }),
        change({ id: 'today-planned', date: TODAY, planned: true }),
        change({ id: 'last', date: '2026-12-17', planned: true }),
        change({ id: 'after', date: '2026-12-18', planned: true }),
      ]),
    },
  ]
  const { recent, coming } = selectAround(records, TODAY, 10)
  assert.deepEqual(recent.map((p) => p.point.id), ['today', 'first'])
  assert.deepEqual(coming.map((p) => p.point.id), ['today-planned', 'last'])
})

test('around today: a record that is over has nothing coming, though its deadline is ahead', () => {
  const delivered = {
    title: 'Consegnata in anticipo',
    relevance: 3,
    over: true,
    points: build({ ...NO_DATES, targetOn: '2027-03-31', endedOn: '2026-11-01' }),
  }
  const { recent, coming } = selectAround([delivered], TODAY, 180)
  assert.deepEqual([recent.map((p) => p.point.kind), coming], [['ended'], []])
})
