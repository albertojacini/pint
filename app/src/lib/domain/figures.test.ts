import { test } from 'node:test'
import assert from 'node:assert/strict'
import { keyFigures, type Figure } from './figures.ts'

const figure = (fields: Partial<Figure>): Figure => ({
  id: `${fields.label}-${fields.day}`,
  label: 'Stazioni',
  value: 1,
  unit: 'stazioni',
  standing: 'observed',
  day: '2024-01-01',
  position: 0,
  source: null,
  ...fields,
})

test('the key figures are the latest observed Figure of each label, by position, then label', () => {
  const figures = [
    figure({ label: 'Tariffa', day: '2024-01-01', value: 2.2, position: 1 }),
    figure({ label: 'Viaggiatori', day: '2023-12-31', value: 500, position: 0 }),
    figure({ label: 'Tariffa', day: '2026-01-01', value: 2.5, position: 1 }),
    figure({ label: 'Lunghezza', day: '2020-01-01', value: 15, position: 1 }),
  ]
  assert.deepEqual(keyFigures(figures).map((f) => [f.label, f.value]), [['Viaggiatori', 500], ['Lunghezza', 15], ['Tariffa', 2.5]])
})

test('an intended Figure is never a key figure', () => {
  assert.deepEqual(keyFigures([figure({ standing: 'intended', day: '2030-01-01' }), figure({ standing: 'intended', day: null })]), [])
})
