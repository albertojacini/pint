import { test } from 'node:test'
import assert from 'node:assert/strict'
import { goldEntries } from './gold.mjs'

const UNDER_TRANSPORT = new Set(['transport-and-infrastructure', 'public-transport'])

const old = (key, kind, verdict, category) => ({ key, title: key, names: [], kind, verdict, category, reason: null, notes: null })

test('an old Candidate whose record has a Category under another root is left out; one with no Category is kept', () => {
  const entries = goldEntries(
    [
      old('metro', 'provision', 'new', 'public-transport'),
      old('asili-nido', 'provision', 'new', 'education'),
      old('area-b', 'provision', 'not-a-provision', null),
      old('nuova-tramvia', 'initiative', 'unresolved', null),
    ],
    UNDER_TRANSPORT
  )
  assert.deepEqual(
    entries.map((e) => [e.key, e.verdict, e.category]),
    [
      ['metro', 'provision', 'public-transport'],
      ['area-b', 'neither', null],
      ['nuova-tramvia', null, null],
    ]
  )
})
