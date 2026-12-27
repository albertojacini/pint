/**
 * The `change` Edit's rules: what one Change of a record may say, and how it
 * is written (gov_changes). Used by edits.mjs, which proposes and applies it,
 * and which also writes the Changes that replacing a value leaves
 * (recordMove). Vocabulary: GLOSSARY.md, "Change". Field meanings:
 * app/src/lib/db/schema/government.ts.
 */

import { one, all, insert, update, isoDay, isDay } from '../db/sql.mjs'
import { KIND_OF, STATUSES } from '../inventory/store.mjs'
import { checkQuote } from '../documents/store.mjs'

/** What a Change is about. */
export const CHANGE_KINDS = ['step', 'postponed', 'cost', 'status', 'parameter', 'other']

/** A description is one line of at most this many characters. */
export const CHANGE_DESCRIPTION_MAX = 160

const COLUMNS = ['kind', 'date', 'type', 'seen', 'description', 'field', 'old_value', 'new_value', 'initiative_id']
const EMPTY = { type: 'actual', seen: false, description: null, field: null, old_value: null, new_value: null, initiative_id: null }

// The days that open and close a record: columns of its own, never Changes.
const LIFECYCLE = ['first_named', 'started', 'target', 'ended', 'starts', 'ends', 'first_named_on', 'started_on', 'ended_on', 'starts_on']

// The one column a kind moves, given or not.
const FIELD_OF = { postponed: 'target_on', cost: 'planned_cost' }

/** Whether a change Edit states nothing a Document shows: it removes a Change. */
export const changeNeedsNoDocument = (payload) => payload.kind === null

/** A Change as its columns, whole: what is left out is empty, and a deadline or a cost names its field. */
export const wholeChange = (change) => {
  const whole = Object.fromEntries(COLUMNS.map((c) => [c, isoDay(change[c]) ?? EMPTY[c] ?? null]))
  return { ...whole, field: whole.field ?? FIELD_OF[whole.kind] ?? null }
}

/**
 * The Change among `changes` that a given one says again: the same kind and
 * values, on the same day. A deadline or a cost that went from one value to
 * another did it once, so on any day; and so did any value whose move is dated
 * only by the day Pint saw it.
 */
export function sameChange(changes, given) {
  const c = wholeChange(given)
  return changes.find((row) => {
    const r = wholeChange(row)
    const once = c.field !== null && (r.seen || c.kind in FIELD_OF)
    return ['kind', 'field', 'old_value', 'new_value'].every((f) => r[f] === c[f]) && (once || r.date === c.date)
  })
}

const changesOf = (db, { table, row }) =>
  all(db, `SELECT * FROM gov_changes WHERE target_type = $1 AND target_id = $2 ORDER BY date, created_at`, [KIND_OF[table], row.id])

// Check what a Change says, whole.
async function checkChange(db, table, c) {
  const kind = KIND_OF[table]
  for (const v of [c.kind, c.field]) if (LIFECYCLE.includes(v)) throw new Error(`"${v}" is a date of the record itself, set by an update: never a Change`)
  if (!CHANGE_KINDS.includes(c.kind)) throw new Error(`kind "${c.kind}": one of ${CHANGE_KINDS.join(', ')}`)
  if (!isDay(c.date)) throw new Error(`date "${c.date}" is not a day as YYYY-MM-DD`)
  if (!['actual', 'planned'].includes(c.type)) throw new Error(`type "${c.type}": actual or planned`)
  if (c.type === 'actual' && c.date > new Date().toISOString().slice(0, 10)) throw new Error(`${c.date} is still to come: it is planned, not actual`)
  if (typeof c.seen !== 'boolean') throw new Error('seen is true or false')
  for (const f of ['description', 'field', 'old_value', 'new_value']) {
    if (c[f] !== null && (typeof c[f] !== 'string' || !c[f].trim())) throw new Error(`${f} ${JSON.stringify(c[f])} is text`)
  }
  if (c.description && (c.description.length > CHANGE_DESCRIPTION_MAX || c.description.includes('\n'))) {
    throw new Error(`A description is one line of at most ${CHANGE_DESCRIPTION_MAX} characters, not ${c.description.length}`)
  }
  if (!c.field && (c.old_value ?? c.new_value) !== null) throw new Error('A Change with an old or a new value names what moved (field)')

  const both = c.old_value !== null && c.new_value !== null
  if (c.kind in FIELD_OF) {
    if (kind !== 'initiative') throw new Error(`A ${c.kind} Change is of an Initiative`)
    if (c.field !== FIELD_OF[c.kind]) throw new Error(`A ${c.kind} Change is of ${FIELD_OF[c.kind]}, not ${c.field}`)
    if (!both) throw new Error(`A ${c.kind} Change gives old_value and new_value`)
    const written = c.kind === 'cost' ? (v) => /^\d+$/.test(v) : isDay
    if (![c.old_value, c.new_value].every(written)) throw new Error(`The values of a ${c.kind} Change are ${c.kind === 'cost' ? 'whole units of the currency, as text' : 'days as YYYY-MM-DD'}`)
  } else if (c.kind === 'status') {
    const written = { status: (v) => STATUSES[kind].includes(v), ...(kind === 'provision' && { ends_on: isDay }) }[c.field]
    if (!written) throw new Error(`A status Change is of status${kind === 'provision' ? ' or ends_on' : ''} (field)`)
    if (!both || ![c.old_value, c.new_value].every(written)) throw new Error(`A status Change gives old_value and new_value, as ${c.field} holds them`)
  } else {
    if (Object.values(FIELD_OF).includes(c.field) || c.field === 'status' || c.field === 'ends_on') throw new Error(`A move of ${c.field} is a postponed, cost or status Change, not ${c.kind}`)
    // The pages word only the moves of the record's own columns by themselves.
    if (!c.description) throw new Error(`A ${c.kind} Change has a description`)
  }
  if (both && c.old_value === c.new_value) throw new Error(`A Change that moves nothing: ${c.field} is ${c.new_value} before and after`)
  if (c.initiative_id && !(await one(db, `SELECT 1 FROM gov_initiatives WHERE id = $1`, [c.initiative_id]))) throw new Error(`No Initiative ${c.initiative_id} to have produced the Change`)
}

/**
 * Check a change Edit on a record. Its payload is one of
 *   { kind, date, description, type?, seen?, field?, old_value?, new_value?,
 *     initiative_id?, quote }                       adds a Change;
 *   { change_id, quote, ...the fields to correct }  corrects one: a date given
 *     without `seen` is the day it happened;
 *   { change_id, kind: null }                       removes one.
 * Refused when the record already has the Change (sameChange); when it writes
 * nothing; and, while proposing, when the quote is not in the first Document
 * named, or another change Edit of the same Change waits.
 * @param {{ table, row }} record
 * @param {{ applying?: boolean, documentIds?: string[] }} options
 * @returns {{ payload, existing }}  the payload as stored, and the row it
 *   changes, if any: applying, also the Change the record was given since the
 *   Edit was proposed, by an Edit that moved the same value.
 */
export async function changePayload(db, record, payload, { applying = false, documentIds = [] } = {}) {
  const { table, row } = record
  const unknown = Object.keys(payload).filter((f) => !['change_id', 'quote', ...COLUMNS].includes(f))
  if (unknown.length) throw new Error(`A change Edit sets ${COLUMNS.join(', ')}, with change_id and quote: not ${unknown.join(', ')}`)
  const { change_id, quote, ...given } = payload
  const has = await changesOf(db, record)
  const existing = has.find((c) => c.id === change_id)
  if (change_id && !existing) throw new Error(`${row.title} has no Change ${change_id}`)

  if (given.kind === null) {
    if (!existing) throw new Error('A Change is removed by its change_id')
    if (!applying) await refuseWaiting(db, row, { change_id })
    return { payload: { change_id, kind: null }, existing }
  }

  if (given.date && existing && given.seen === undefined) given.seen = false
  const before = existing && wholeChange(existing)
  const change = wholeChange({ ...before, ...given })
  await checkChange(db, table, change)
  const same = sameChange(has.filter((c) => c !== existing), change)
  if (same && !(applying && !existing && change.field)) throw new Error(`${row.title} already has this Change (${change.kind}, ${isoDay(same.date)}): correct it (change_id) ${same.id}`)

  const changed = existing ? Object.fromEntries(Object.keys(given).filter((f) => change[f] !== before[f]).map((f) => [f, change[f]])) : change
  if (!Object.keys(changed).length) throw new Error(`A change Edit that writes nothing: ${row.title} already has it so`)
  if (!applying) {
    await checkQuote(db, documentIds[0], quote)
    await refuseWaiting(db, row, { change_id, change })
  }
  return { payload: { ...(existing && { change_id }), ...changed, ...(quote && { quote }) }, existing: existing ?? same }
}

// Refuse a second Edit of one Change while the first waits.
async function refuseWaiting(db, row, { change_id, change }) {
  const waiting = await all(db, `SELECT id, payload FROM research_edits WHERE operation = 'change' AND target_id = $1 AND state IN ('pending', 'approved')`, [row.id])
  const twin = waiting.find(({ payload }) => (change_id || payload.change_id ? payload.change_id === change_id : sameChange([payload], change)))
  if (twin) throw new Error(`${row.title} already has a change Edit waiting for this Change (${twin.id})`)
}

// Name Documents as showing a Change.
async function showChange(db, changeId, documentIds) {
  for (const id of documentIds) {
    await db.query(`INSERT INTO gov_change_documents (change_id, document_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [changeId, id])
  }
}

/** Write an approved change Edit, checked again as the record is now. */
export async function writeChange(db, record, { payload: proposed, document_ids: documentIds }) {
  const { payload, existing } = await changePayload(db, record, proposed, { applying: true })
  if (payload.kind === null) return db.query(`DELETE FROM gov_changes WHERE id = $1`, [existing.id])
  const { change_id: _, quote, ...columns } = payload
  const change = existing
    ? await update(db, 'gov_changes', existing.id, columns)
    : await insert(db, 'gov_changes', { target_type: KIND_OF[record.table], target_id: record.row.id, ...columns })
  await showChange(db, change.id, documentIds)
}

/**
 * Write the Change of a value an applied Edit replaced. When the record's last
 * Change of that field already says the same move (one read in a Document),
 * only the Documents are added to it.
 */
export async function recordMove(db, record, move, documentIds) {
  const last = (await changesOf(db, record)).filter((c) => c.field === move.field).at(-1)
  const told = last && last.old_value === move.old_value && last.new_value === move.new_value
  const change = told ? last : await insert(db, 'gov_changes', { target_type: KIND_OF[record.table], target_id: record.row.id, ...move })
  await showChange(db, change.id, documentIds)
}
