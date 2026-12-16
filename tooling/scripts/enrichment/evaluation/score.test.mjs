import { test } from 'node:test'
import assert from 'node:assert/strict'
import { score } from './score.mjs'

// A field list of the shape of ../fields.mjs: two read fields of Provisions,
// one composed, one read field of Initiatives, and a judged one.
const FIELDS = [
  { field: 'icon', record: 'provision', kind: 'judged' },
  { field: 'status', record: 'provision', kind: 'read' },
  { field: 'description', record: 'provision', kind: 'read', composed: true },
  { field: 'target_on', record: 'initiative', kind: 'read' },
]

const gold = (records) => ({ entity: 'comune-di-milano', rootCategory: 'transport-and-infrastructure', records })

// The tally of one field, as [found, right, wrong, not found].
const tally = (result, record, field) => {
  const f = result.fields.find((f) => f.record === record && f.field === field)
  return [f.found, f.right, f.wrong.length, f.notFound.length]
}

test('a value Enrichment read as the gold has it is found and right', () => {
  const result = score(
    gold([{ kind: 'provision', title: 'Area B', names: [], fields: { status: 'active' } }]),
    [{ kind: 'provision', title: 'Area B', fields: { status: 'active' } }],
    FIELDS
  )
  assert.deepEqual(tally(result, 'provision', 'status'), [1, 1, 0, 0])
})

test('a value other than the gold is wrong; none where the gold has one is not found', () => {
  const result = score(
    gold([
      { kind: 'provision', title: 'Area B', names: [], fields: { status: 'active' } },
      { kind: 'provision', title: 'Area C', names: [], fields: { status: 'active' } },
      { kind: 'initiative', title: 'Prolungamento M5', names: [], fields: { target_on: '2031-12-31' } },
    ]),
    [
      { kind: 'provision', title: 'Area B', fields: { status: 'ended' } },
      { kind: 'provision', title: 'Area C', fields: { status: null } },
      { kind: 'initiative', title: 'Prolungamento M5', fields: { target_on: '2031-12-31' } },
    ],
    FIELDS
  )
  assert.deepEqual(tally(result, 'provision', 'status'), [1, 0, 1, 1])
  assert.deepEqual(tally(result, 'initiative', 'target_on'), [1, 1, 0, 0])
  const status = result.fields.find((f) => f.field === 'status')
  assert.deepEqual(status.wrong, [{ title: 'Area B', gold: 'active', value: 'ended' }])
  assert.deepEqual(status.notFound, [{ title: 'Area C', gold: 'active' }])
})

test('where the gold says "not stated", a value is wrong and none is no miss', () => {
  const result = score(
    gold([
      { kind: 'initiative', title: 'Funivia', names: [], fields: { target_on: 'not stated' } },
      { kind: 'initiative', title: 'Navigli', names: [], fields: { target_on: 'not stated' } },
    ]),
    [
      { kind: 'initiative', title: 'Funivia', fields: { target_on: '2030-01-01' } },
      { kind: 'initiative', title: 'Navigli', fields: { target_on: null } },
    ],
    FIELDS
  )
  assert.deepEqual(tally(result, 'initiative', 'target_on'), [1, 0, 1, 0])
  assert.deepEqual(result.fields.find((f) => f.field === 'target_on').wrong, [{ title: 'Funivia', gold: 'not stated', value: '2030-01-01' }])
})

test('a field the gold leaves out is not scored; a field Enrichment never had a Gap for is unread', () => {
  const result = score(
    gold([
      { kind: 'provision', title: 'Area B', names: [], fields: { description: 'La zona a basse emissioni.' } },
      { kind: 'provision', title: 'Area C', names: [], fields: { status: 'active' } },
    ]),
    [
      { kind: 'provision', title: 'Area B', fields: { status: 'active', description: 'Zona a basse emissioni.' } },
      { kind: 'provision', title: 'Area C', fields: {} },
    ],
    FIELDS
  )
  assert.deepEqual(tally(result, 'provision', 'status'), [0, 0, 0, 0])
  assert.deepEqual(result.fields.find((f) => f.field === 'status').unread, [{ title: 'Area C', gold: 'active' }])
})

test('a composed field (a description) is right when present, whatever its wording', () => {
  const result = score(
    gold([
      { kind: 'provision', title: 'Area B', names: [], fields: { description: 'La zona a basse emissioni della città.' } },
      { kind: 'provision', title: 'Area C', names: [], fields: { description: 'not stated' } },
    ]),
    [
      { kind: 'provision', title: 'Area B', fields: { description: 'Area B vieta i veicoli più inquinanti.' } },
      { kind: 'provision', title: 'Area C', fields: { description: 'Area C è a pagamento.' } },
    ],
    FIELDS
  )
  assert.deepEqual(tally(result, 'provision', 'description'), [2, 1, 1, 0])
})

test('a structured value is right whatever the order of its keys and of its list', () => {
  const fields = [{ field: 'targets', record: 'initiative', kind: 'read' }]
  const result = score(
    gold([
      {
        kind: 'initiative',
        title: 'M4',
        names: [],
        fields: { targets: [{ provision: 'metro', effect: 'extends' }, { provision: 'bus-90', effect: 'replaces' }] },
      },
    ]),
    [{ kind: 'initiative', title: 'M4', fields: { targets: [{ effect: 'replaces', provision: 'bus-90' }, { effect: 'extends', provision: 'metro' }] } }],
    fields
  )
  assert.deepEqual(tally(result, 'initiative', 'targets'), [1, 1, 0, 0])
})

test('a gold record answers to a record of its kind by title or name; one with none is unmatched', () => {
  const result = score(
    gold([
      { kind: 'provision', title: 'Zona a traffico limitato Area C', names: ['Area C'], fields: { status: 'active' } },
      { kind: 'initiative', title: 'Area C', names: [], fields: { target_on: '2030-01-01' } },
      { kind: 'provision', title: 'Città 30', names: [], fields: { status: 'active' } },
    ]),
    [
      { kind: 'provision', title: 'AREA C', fields: { status: 'active' } },
      { kind: 'provision', title: 'Citta 30!', fields: { status: 'active' } },
    ],
    FIELDS
  )
  assert.deepEqual(tally(result, 'provision', 'status'), [2, 2, 0, 0])
  assert.deepEqual(result.unmatched.map((g) => [g.kind, g.title]), [['initiative', 'Area C']])
})

test('judged fields (icons) are not scored', () => {
  const result = score(
    gold([{ kind: 'provision', title: 'Area B', names: [], fields: { icon: { mark: { glyph: 'Car' } } } }]),
    [{ kind: 'provision', title: 'Area B', fields: { icon: { mark: { glyph: 'Bike' } } } }],
    FIELDS
  )
  assert.deepEqual(result.fields.map((f) => f.field), ['status', 'description', 'target_on'])
})

test('a Gap not applicable reads as "not stated": right where the gold says so, wrong where it has a value, never a miss', () => {
  const result = score(
    gold([
      { kind: 'initiative', title: 'Funivia', names: [], fields: { target_on: 'not stated' } },
      { kind: 'initiative', title: 'Navigli', names: [], fields: { target_on: '2030-01-01' } },
    ]),
    [
      { kind: 'initiative', title: 'Funivia', fields: { target_on: 'not stated' } },
      { kind: 'initiative', title: 'Navigli', fields: { target_on: 'not stated' } },
    ],
    FIELDS
  )
  const f = result.fields.find((f) => f.field === 'target_on')
  assert.deepEqual(f.notFound, [])
  assert.deepEqual(f.wrong, [{ title: 'Navigli', gold: '2030-01-01', value: 'not stated' }])
})
