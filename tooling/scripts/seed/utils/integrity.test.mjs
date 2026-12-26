import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkSeedIntegrity, assertSeedIntegrity } from './integrity.mjs'

const TODAY = '2026-12-07'

// A small, sound dataset. Each test breaks one thing in a copy of it.
function soundData() {
  return {
    provisionTypeCodes: ['ownership', 'infrastructure', 'hosting'],
    entities: [{ name: 'Comune di Milano' }, { name: 'Regione Lombardia' }],
    administrations: [
      { name: 'Milan 2021-2026', entity: 'Comune di Milano' },
      { name: 'Lombardia 2023-2028', entity: 'Regione Lombardia' },
    ],
    events: [{ title: 'Delibera M1' }],
    provisions: [
      { entity: 'Comune di Milano', title: 'Partecipazioni', types: ['ownership'], status: 'active' },
      {
        entity: 'Comune di Milano',
        title: 'Partecipazione ATM',
        parent: 'Partecipazioni',
        types: ['ownership'],
        status: 'active',
      },
      { entity: 'Comune di Milano', title: 'Metropolitana', types: ['infrastructure'], status: 'active' },
      {
        entity: 'Comune di Milano',
        title: 'Expo 2015',
        types: ['hosting'],
        status: 'ended',
        startsOn: '2015-05-01',
        endsOn: '2015-10-31',
      },
    ],
    initiatives: [
      {
        entity: 'Comune di Milano',
        administration: 'Milan 2021-2026',
        title: 'Prolungamento M1',
        status: 'in_progress',
        provisions: [{ title: 'Metropolitana', effect: 'changes' }],
      },
      {
        // Another entity's initiative on the same provision is allowed.
        entity: 'Regione Lombardia',
        title: 'Cofinanziamento M1',
        status: 'in_progress',
        provisions: [{ title: 'Metropolitana', effect: 'changes' }],
      },
    ],
    changes: [
      {
        event: 'Delibera M1',
        targetType: 'provision',
        targetName: 'Metropolitana',
        initiative: 'Prolungamento M1',
        kind: 'parameter',
        description: 'Tre nuove stazioni',
      },
      { targetType: 'initiative', targetName: 'Prolungamento M1', kind: 'step', description: 'Avvio cantieri' },
    ],
  }
}

function problemsWith(mutate) {
  const data = soundData()
  mutate(data)
  return checkSeedIntegrity(data, TODAY)
}

test('sound data has no problems', () => {
  assert.deepEqual(checkSeedIntegrity(soundData(), TODAY), [])
  assert.doesNotThrow(() => assertSeedIntegrity(soundData(), TODAY))
})

test('an unknown provision type code is a problem', () => {
  const problems = problemsWith((d) => (d.provisions[3].types = ['program']))
  assert.equal(problems.length, 1)
  assert.match(problems[0], /Expo 2015.*unknown provision type "program"/)
})

test('an ended provision whose end date has not passed is a problem', () => {
  const problems = problemsWith((d) => (d.provisions[3].endsOn = '2030-01-01'))
  assert.match(problems[0], /Expo 2015.*status is ended but it ends on 2030-01-01/)
})

test('an ended provision with no end date is a problem', () => {
  const problems = problemsWith((d) => delete d.provisions[3].endsOn)
  assert.match(problems[0], /Expo 2015.*status is ended but it has no end date/)
})

test('an active provision whose end date has passed is a problem', () => {
  const problems = problemsWith((d) => (d.provisions[3].status = 'active'))
  assert.match(problems[0], /Expo 2015.*status is active but it ended on 2015-10-31/)
})

test('an active provision that has not started is a problem', () => {
  const problems = problemsWith((d) => (d.provisions[2].startsOn = '2030-01-01'))
  assert.match(problems[0], /Metropolitana.*status is active but it starts on 2030-01-01/)
})

test('a planned provision that already started is a problem', () => {
  const problems = problemsWith((d) => {
    d.provisions[2].status = 'planned'
    d.provisions[2].startsOn = '2020-01-01'
  })
  assert.match(problems[0], /Metropolitana.*status is planned but it started on 2020-01-01/)
})

test('a planned provision with a future or unknown start date is fine', () => {
  assert.deepEqual(
    problemsWith((d) => {
      d.provisions[2].status = 'planned'
      d.provisions[2].startsOn = '2030-01-01'
    }),
    []
  )
  assert.deepEqual(problemsWith((d) => (d.provisions[2].status = 'planned')), [])
})

test('a parent that does not exist is a problem', () => {
  const problems = problemsWith((d) => (d.provisions[1].parent = 'Partecipazzioni'))
  assert.match(problems[0], /Partecipazione ATM.*parent "Partecipazzioni" does not exist/)
})

test('a parent in another entity is a problem', () => {
  const problems = problemsWith((d) => (d.provisions[0].entity = 'Regione Lombardia'))
  assert.match(problems[0], /Partecipazione ATM.*belongs to another entity \(Regione Lombardia\)/)
})

test('a cycle in the provision tree is a problem', () => {
  const problems = problemsWith((d) => (d.provisions[0].parent = 'Partecipazione ATM'))
  assert.ok(problems.some((p) => /its parents form a cycle/.test(p)))
})

test('an initiative of an unknown entity is a problem', () => {
  const problems = problemsWith((d) => (d.initiatives[1].entity = 'Stato'))
  assert.match(problems[0], /Cofinanziamento M1.*entity "Stato" does not exist/)
})

test("an initiative launched by another entity's administration is a problem", () => {
  const problems = problemsWith((d) => (d.initiatives[0].administration = 'Lombardia 2023-2028'))
  assert.match(problems[0], /Prolungamento M1.*belongs to another entity/)
})

test('an initiative that targets a provision that does not exist is a problem', () => {
  const problems = problemsWith((d) => (d.initiatives[0].provisions[0].title = 'Metro'))
  assert.match(problems[0], /Prolungamento M1.*targets provision "Metro", which does not exist/)
})

test('a delivered initiative with no end date is a problem', () => {
  const problems = problemsWith((d) => (d.initiatives[0].status = 'delivered'))
  assert.match(problems[0], /Prolungamento M1.*status is delivered but it has no endedOn/)
})

test('an open initiative with an end date is a problem', () => {
  const problems = problemsWith((d) => (d.initiatives[0].endedOn = '2026-01-01'))
  assert.match(problems[0], /Prolungamento M1.*status is in_progress but it has endedOn/)
})

test('two initiatives with the same title are a problem', () => {
  const problems = problemsWith((d) => (d.initiatives[1].title = 'Prolungamento M1'))
  assert.ok(problems.some((p) => /duplicate title/.test(p)))
})

test('a change whose target does not exist is a problem', () => {
  const problems = problemsWith((d) => (d.changes[1].targetName = 'Prolungamento M2'))
  assert.match(problems[0], /Avvio cantieri.*initiative "Prolungamento M2" does not exist/)
})

test('a change that names an initiative that does not exist is a problem', () => {
  const problems = problemsWith((d) => (d.changes[0].initiative = 'Prolungamento M2'))
  assert.match(problems[0], /Tre nuove stazioni.*initiative "Prolungamento M2" does not exist/)
})

test('a change of a kind that does not exist is a problem', () => {
  const problems = problemsWith((d) => (d.changes[1].kind = 'started'))
  assert.match(problems[0], /Avvio cantieri.*unknown kind "started"/)
})

test('a change that cites an event that does not exist is a problem', () => {
  const problems = problemsWith((d) => (d.changes[0].event = 'Delibera M2'))
  assert.match(problems[0], /Tre nuove stazioni.*event "Delibera M2" does not exist/)
})

test('every problem is reported in one error', () => {
  const data = soundData()
  data.provisions[3].types = ['program']
  data.changes[0].event = 'Delibera M2'
  assert.throws(() => assertSeedIntegrity(data, TODAY), (error) => {
    assert.match(error.message, /unknown provision type "program"/)
    assert.match(error.message, /event "Delibera M2" does not exist/)
    return true
  })
})
