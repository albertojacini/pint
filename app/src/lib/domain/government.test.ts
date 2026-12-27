import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isOver } from './government.ts'

const TODAY = '2026-06-15'

test('a Provision is over once ended, or past its last day', () => {
  const over = (status: 'planned' | 'active' | 'ended' | null, endsOn: string | null = null) => isOver({ kind: 'provision', status, endsOn }, TODAY)
  assert.deepEqual([over(null), over('active'), over('active', TODAY), over('planned', '2027-01-01')], [false, false, false, false])
  assert.deepEqual([over('ended'), over('active', '2026-06-14')], [true, true])
})

test('an Initiative is over once delivered or dropped, or on its end day', () => {
  const over = (status: 'announced' | 'in_progress' | 'delivered' | 'dropped' | null, endedOn: string | null = null) => isOver({ kind: 'initiative', status, endedOn }, TODAY)
  assert.deepEqual([over(null), over('announced'), over('in_progress', '2026-07-01')], [false, false, false])
  assert.deepEqual([over('delivered'), over('dropped'), over(null, TODAY)], [true, true, true])
})
