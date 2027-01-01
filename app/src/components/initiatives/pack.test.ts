import test from 'node:test'
import assert from 'node:assert/strict'
import { pack } from './pack.ts'

const sameDay = (count: number, x: number) => Array.from({ length: count }, (_, item) => ({ item, x, r: 3 }))

test('no two dots touch, none goes below the floor or out of the width', () => {
  const { placed, height } = pack([...sameDay(20, 50), { item: 99, x: 52, r: 9 }], 100, 8, 100)
  assert.equal(placed.length, 21)
  for (const a of placed) {
    assert.ok(a.y >= a.r && a.y + a.r <= height && a.x >= a.r && a.x <= 100 - a.r)
    for (const b of placed) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r)
  }
})

test('a dot moves aside by no more than the drift', () => {
  for (const { x } of pack(sameDay(20, 50), 100, 8, 100).placed) assert.ok(Math.abs(x - 50) <= 8)
})

test('a dot stays on its side of the wall', () => {
  const { placed } = pack([...sameDay(10, 48), ...sameDay(10, 52).map((d) => ({ ...d, item: d.item + 10 }))], 100, 8, 50)
  for (const { item, x, r } of placed) assert.ok(item < 10 ? x + r <= 50 : x - r >= 50)
})
