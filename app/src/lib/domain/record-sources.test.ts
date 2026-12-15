import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sourceLabel } from './record-sources.ts'

test('a Document is named by its title', () => {
  assert.equal(
    sourceLabel({ title: 'Area C', url: 'https://www.comune.milano.it/area-c' }),
    'Area C'
  )
})

test('a Document without a title is named by its address, without scheme or www', () => {
  assert.equal(
    sourceLabel({ title: null, url: 'https://www.comune.milano.it/area-c?x=1' }),
    'comune.milano.it/area-c?x=1'
  )
})

test('a blank title falls back to the address', () => {
  assert.equal(
    sourceLabel({ title: '  ', url: 'http://regione.lombardia.it/' }),
    'regione.lombardia.it/'
  )
})

test('a Document with neither title nor address has no name', () => {
  assert.equal(sourceLabel({ title: null, url: null }), null)
})
