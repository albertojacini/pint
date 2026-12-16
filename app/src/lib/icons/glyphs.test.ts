// Every glyph a vocabulary entry or a badge names can be drawn.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { glyphs, badges } from './vocabulary.mjs'
import { GLYPHS } from './glyphs.ts'

test('every glyph and badge glyph of the vocabulary has its component', () => {
  const named = [...Object.keys(glyphs), ...badges.flatMap((b) => ('glyph' in b.mark && b.mark.glyph ? [b.mark.glyph] : []))]
  assert.deepEqual(named.filter((name) => !GLYPHS[name]), [])
})
