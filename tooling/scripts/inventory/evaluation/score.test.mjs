import { test } from 'node:test'
import assert from 'node:assert/strict'
import { score } from './score.mjs'

// Two roots: transport (with a child) and health.
const UNDER_TRANSPORT = new Set(['transport-and-infrastructure', 'public-transport'])

const gold = (entries) => ({ entity: 'comune-di-milano', rootCategory: 'transport-and-infrastructure', entries })

test('a perfect match leaves all five lists empty', () => {
  const result = score(
    gold([
      { key: 'metro', title: 'Metropolitana', names: ['Metro'], kind: 'provision', verdict: 'provision', category: 'public-transport' },
      { key: 'area-b', title: 'Area B', names: [], kind: 'provision', verdict: 'neither', category: null },
    ]),
    [
      { key: 'metropolitana', title: 'Metro', names: [], category: 'public-transport', verdict: 'provision' },
      { key: 'area-b', title: 'AREA B', names: [], category: 'transport-and-infrastructure', verdict: 'neither' },
    ],
    UNDER_TRANSPORT
  )
  assert.deepEqual(result, { missing: [], extra: [], split: [], merged: [], wrongKind: [] })
})

test('a gold entry no Candidate answers to by name is missing', () => {
  const result = score(
    gold([
      { key: 'metro', title: 'Metropolitana', names: [], kind: 'provision', verdict: 'provision', category: null },
      { key: 'area-c', title: 'Area C', names: ['Congestion charge'], kind: 'provision', verdict: 'provision', category: null },
    ]),
    [{ key: 'metro', title: 'Metropolitana', names: [], category: 'public-transport', verdict: 'provision' }],
    UNDER_TRANSPORT
  )
  assert.deepEqual(result.missing.map((g) => g.key), ['area-c'])
  assert.deepEqual(result.extra, [])
})

test('a Candidate answering to no gold entry is extra', () => {
  const result = score(
    gold([{ key: 'metro', title: 'Metropolitana', names: [], kind: 'provision', verdict: 'provision', category: null }]),
    [
      { key: 'metro', title: 'Metropolitana', names: [], category: 'public-transport', verdict: 'provision' },
      { key: 'funivia', title: 'Funivia dei Navigli', names: [], category: 'public-transport', verdict: 'initiative' },
    ],
    UNDER_TRANSPORT
  )
  assert.deepEqual(result.extra.map((c) => c.key), ['funivia'])
  assert.deepEqual(result.missing, [])
})

test('a Candidate matched one to one with a different Verdict is of the wrong kind', () => {
  const result = score(
    gold([
      { key: 'm4', title: 'Linea M4', names: [], kind: 'initiative', verdict: 'initiative', category: null },
      { key: 'piano', title: 'PUMS', names: [], kind: 'provision', verdict: 'neither', category: null },
    ]),
    [
      { key: 'linea-m4', title: 'Linea M4', names: [], category: 'public-transport', verdict: 'provision' },
      { key: 'pums', title: 'PUMS', names: [], category: 'transport-and-infrastructure', verdict: 'provision' },
    ],
    UNDER_TRANSPORT
  )
  assert.deepEqual(
    result.wrongKind.map(({ gold, candidate }) => [gold.key, gold.verdict, candidate.key, candidate.verdict]),
    [
      ['m4', 'initiative', 'linea-m4', 'provision'],
      ['piano', 'neither', 'pums', 'provision'],
    ]
  )
  assert.deepEqual([result.missing, result.extra], [[], []])
})

test('one gold entry answered by two Candidates is split in two', () => {
  const result = score(
    gold([{ key: 'ztl', title: 'Zone a traffico limitato', names: ['ZTL', 'ZTL Isola'], kind: 'provision', verdict: 'provision', category: null }]),
    [
      { key: 'ztl', title: 'ZTL', names: [], category: 'transport-and-infrastructure', verdict: 'provision' },
      { key: 'ztl-isola', title: 'ZTL Isola', names: [], category: 'transport-and-infrastructure', verdict: 'provision' },
    ],
    UNDER_TRANSPORT
  )
  assert.deepEqual(
    result.split.map(({ gold, candidates }) => [gold.key, candidates.map((c) => c.key)]),
    [['ztl', ['ztl', 'ztl-isola']]]
  )
  assert.deepEqual([result.missing, result.extra, result.merged, result.wrongKind], [[], [], [], []])
})

test('one Candidate answering to two gold entries merged them wrongly', () => {
  const result = score(
    gold([
      { key: 'area-b', title: 'Area B', names: [], kind: 'provision', verdict: 'provision', category: null },
      { key: 'area-c', title: 'Area C', names: [], kind: 'provision', verdict: 'provision', category: null },
    ]),
    [{ key: 'aree', title: 'Area B e Area C', names: ['Area B', 'Area C'], category: 'transport-and-infrastructure', verdict: 'provision' }],
    UNDER_TRANSPORT
  )
  assert.deepEqual(
    result.merged.map(({ candidate, gold }) => [candidate.key, gold.map((g) => g.key)]),
    [['aree', ['area-b', 'area-c']]]
  )
  assert.deepEqual([result.missing, result.extra, result.split, result.wrongKind], [[], [], [], []])
})

test('only gold entries and Candidates under the root Category are scored; a gold entry with no Category is under it', () => {
  const result = score(
    gold([
      { key: 'metro', title: 'Metropolitana', names: [], kind: 'provision', verdict: 'provision', category: null },
      { key: 'ospedali', title: 'Ospedali', names: [], kind: 'provision', verdict: 'other-entity', category: 'health' },
    ]),
    [
      { key: 'metro', title: 'Metropolitana', names: [], category: 'public-transport', verdict: 'provision' },
      { key: 'asili', title: 'Asili nido', names: [], category: 'education', verdict: 'provision' },
    ],
    UNDER_TRANSPORT
  )
  assert.deepEqual(result, { missing: [], extra: [], split: [], merged: [], wrongKind: [] })
})

test('a name that is both a Provision and an Initiative pairs each Candidate with the gold entry of its kind', () => {
  const result = score(
    gold([
      { key: 'olimpiadi', title: 'Olimpiadi 2026', names: [], kind: 'provision', verdict: 'provision', category: null },
      { key: 'olimpiadi-opere', title: 'Olimpiadi 2026', names: [], kind: 'initiative', verdict: 'initiative', category: null },
    ]),
    [
      { key: 'olimpiadi-i', title: 'Olimpiadi 2026', names: [], category: 'transport-and-infrastructure', verdict: 'initiative' },
      { key: 'olimpiadi-p', title: 'Olimpiadi 2026', names: [], category: 'transport-and-infrastructure', verdict: 'provision' },
    ],
    UNDER_TRANSPORT
  )
  assert.deepEqual(result, { missing: [], extra: [], split: [], merged: [], wrongKind: [] })
})

test('a Candidate of the other kind sharing a name does not count as a piece or a merge', () => {
  // Gold has both tracks; the Candidates found only the Provision, and an
  // unrelated Initiative also named after the Games.
  const result = score(
    gold([
      { key: 'olimpiadi', title: 'Olimpiadi 2026', names: [], kind: 'provision', verdict: 'provision', category: null },
      { key: 'olimpiadi-opere', title: 'Opere olimpiche', names: [], kind: 'initiative', verdict: 'initiative', category: null },
    ]),
    [
      { key: 'olimpiadi-p', title: 'Olimpiadi 2026', names: [], category: 'transport-and-infrastructure', verdict: 'provision' },
      { key: 'olimpiadi-i', title: 'Olimpiadi 2026', names: [], category: 'transport-and-infrastructure', verdict: 'initiative' },
    ],
    UNDER_TRANSPORT
  )
  assert.deepEqual(result.missing.map((g) => g.key), ['olimpiadi-opere'])
  assert.deepEqual(result.extra.map((c) => c.key), ['olimpiadi-i'])
  assert.deepEqual([result.split, result.merged, result.wrongKind], [[], [], []])
})

test('a gold entry with no Verdict yet is matched by name but never of the wrong kind', () => {
  const result = score(
    gold([{ key: 'navigli', title: 'Riapertura dei Navigli', names: [], kind: 'initiative', verdict: null, category: null }]),
    [{ key: 'navigli', title: 'Riapertura dei Navigli', names: [], category: 'transport-and-infrastructure', verdict: 'neither' }],
    UNDER_TRANSPORT
  )
  assert.deepEqual(result, { missing: [], extra: [], split: [], merged: [], wrongKind: [] })
})
