import { test } from 'node:test'
import assert from 'node:assert/strict'
import { numberColumns, periodStart } from './artifacts.ts'

test('a chart draws the columns of numbers: not the period, nor one with any text', () => {
  const content = {
    columns: [
      { key: 'period', label: 'Anno' },
      { key: 'riders', label: 'Passeggeri' },
      { key: 'fare', label: 'Tariffa' },
      { key: 'note', label: 'Nota' },
      { key: 'empty', label: 'Vuota' },
    ],
    rows: [
      { period: '2023', riders: 40, fare: 2, note: 'lavori', empty: null },
      { period: '2024', riders: null, fare: 'gratis', note: null, empty: null },
    ],
  }
  assert.deepEqual(numberColumns(content).map((c) => c.key), ['riders'])
})

test('a period starts where it falls in its year', () => {
  assert.equal(periodStart('2024'), 2024)
  assert.equal(periodStart('2024-Q3'), 2024.5)
  assert.equal(periodStart('2024-04'), 2024.25)
  assert.ok(periodStart('2024-01-31') < periodStart('2024-02-01'))
})
