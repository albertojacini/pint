/**
 * The `figure` Edit's rules: what one Figure of a record may say, and how it
 * is written (gov_figures). Used by edits.mjs, which proposes and applies it.
 * Vocabulary: GLOSSARY.md, "Figure". Field meanings:
 * app/src/lib/db/schema/government.ts.
 */

import { one, insert, update, isoDay, isDay } from '../db/sql.mjs'
import { KIND_OF } from '../inventory/records.mjs'
import { checkQuote } from '../documents/store.mjs'

/** What a Figure can be: what was promised, or what is. */
export const STANDINGS = ['intended', 'observed']

/** A label is at most this many words. */
export const LABEL_WORDS = 5

const COLUMNS = ['label', 'value', 'unit', 'standing', 'day', 'position']

/** Whether a figure Edit states nothing a Document shows: it removes a Figure, or only gives it its place. */
export const figureNeedsNoDocument = (payload) =>
  payload.value === null || (payload.figure_id !== undefined && Object.keys(payload).every((f) => ['figure_id', 'position'].includes(f)))

// The column of gov_figures that holds a record of a table.
const linkOf = (table) => `${KIND_OF[table]}_id`

// A row of gov_figures as its columns (pg reads a numeric as a string).
const columnsOf = (row) => Object.fromEntries(COLUMNS.map((c) => [c, c === 'value' ? Number(row[c]) : isoDay(row[c])]))

// Check what a Figure says, whole.
function checkFigure({ label, value, unit, standing, day, position }) {
  if (typeof label !== 'string' || !label) throw new Error('A Figure has a label')
  if (label.split(/\s+/).length > LABEL_WORDS) throw new Error(`label "${label}": at most ${LABEL_WORDS} words`)
  if (!Number.isFinite(value)) throw new Error(`value ${JSON.stringify(value)} is not a number`)
  if (typeof unit !== 'string' || !unit) throw new Error(`${label}: a Figure has a unit`)
  if (!STANDINGS.includes(standing)) throw new Error(`standing "${standing}": intended or observed`)
  if (day !== null && !isDay(day)) throw new Error(`day "${day}" is not a day as YYYY-MM-DD`)
  if (standing === 'observed' && day === null) throw new Error(`${label}: an observed Figure says the day it refers to (day)`)
  if (position !== undefined && !(Number.isInteger(position) && position >= 0)) throw new Error(`position ${position}: a whole number, 0 the first`)
}

/**
 * Check a figure Edit on a record. Its payload is one of
 *   { label, value, unit, standing, day?, position?, quote }  adds a Figure;
 *   { figure_id, quote, ...the fields to correct }            corrects one;
 *   { figure_id, position }   gives its label another place, with no quote;
 *   { figure_id, value: null }                                removes one.
 * Refused when the record already has the label, standing and day in another
 * Figure, or the label in another unit; when it writes nothing; and, while
 * proposing, when the quote is not in the first Document named, or another
 * figure Edit of the same Figure waits.
 * @param {{ table, row }} record
 * @param {{ applying?: boolean, documentIds?: string[] }} options
 * @returns {{ payload, existing }}  the payload as stored, and the row it changes, if any.
 */
export async function figurePayload(db, { table, row }, payload, { applying = false, documentIds = [] } = {}) {
  const unknown = Object.keys(payload).filter((f) => !['figure_id', 'quote', ...COLUMNS].includes(f))
  if (unknown.length) throw new Error(`A figure Edit sets ${COLUMNS.join(', ')}, with figure_id and quote: not ${unknown.join(', ')}`)
  const { figure_id, quote, ...given } = payload
  const existing = figure_id && (await one(db, `SELECT * FROM gov_figures WHERE id = $1 AND ${linkOf(table)} = $2`, [figure_id, row.id]))
  if (figure_id && !existing) throw new Error(`${row.title} has no Figure ${figure_id}`)

  if (given.value === null) {
    if (!existing) throw new Error('A Figure is removed by its figure_id')
    if (!applying) await refuseWaiting(db, row, { figure_id })
    return { payload: { figure_id, value: null }, existing }
  }

  for (const f of ['label', 'unit']) if (typeof given[f] === 'string') given[f] = given[f].trim()
  const before = existing ? columnsOf(existing) : { day: null }
  const figure = { ...before, ...given, day: given.day === undefined ? before.day : given.day }
  checkFigure(figure)
  const { label, standing, day, unit } = figure
  const others = [linkOf(table), 'label'].map((c, i) => `${c} = $${i + 1}`).join(' AND ')
  const same = await one(db, `SELECT id FROM gov_figures WHERE ${others} AND standing = $3 AND day IS NOT DISTINCT FROM $4 AND id IS DISTINCT FROM $5`, [
    row.id, label, standing, day, existing?.id ?? null,
  ])
  if (same) throw new Error(`${row.title} already has ${label}, ${standing}${day ? `, ${day}` : ''}: correct it (figure_id) ${same.id}`)
  // Figures of one label are compared with each other.
  const otherUnit = await one(db, `SELECT unit FROM gov_figures WHERE ${others} AND unit <> $3 AND id IS DISTINCT FROM $4 LIMIT 1`, [row.id, label, unit, existing?.id ?? null])
  if (otherUnit) throw new Error(`${label} of ${row.title} is in ${otherUnit.unit}, not ${unit}: one label has one unit`)

  const changed = existing ? Object.fromEntries(Object.entries(given).filter(([f, v]) => v !== undefined && v !== before[f])) : { ...figure, position: given.position }
  if (existing && !Object.keys(changed).length) throw new Error(`A figure Edit that writes nothing: ${label} of ${row.title} is already so`)
  if (!applying) {
    if (!figureNeedsNoDocument(payload)) await checkQuote(db, documentIds[0], quote)
    await refuseWaiting(db, row, { figure_id, label, standing, day })
  }
  return { payload: { ...(existing && { figure_id }), ...changed, ...(quote && { quote }) }, existing }
}

// Refuse a second Edit of one Figure while the first waits.
async function refuseWaiting(db, row, { figure_id = null, label = null, standing = null, day = null }) {
  const waiting = await one(
    db,
    `SELECT id FROM research_edits WHERE operation = 'figure' AND target_id = $1 AND state IN ('pending', 'approved')
       AND (payload ->> 'figure_id' = $2 OR (payload ->> 'figure_id' IS NULL AND payload ->> 'label' = $3
            AND payload ->> 'standing' = $4 AND payload ->> 'day' IS NOT DISTINCT FROM $5))`,
    [row.id, figure_id, label, standing, day]
  )
  if (waiting) throw new Error(`${row.title} already has a figure Edit waiting for ${label ?? figure_id} (${waiting.id})`)
}

/**
 * Write an approved figure Edit, checked again as the record is now. A Figure
 * added with no position, or given another label, takes its label's, or goes
 * last; a position given is its label's, so every Figure of the label takes it,
 * and a label already there moves down with those after it.
 */
export async function writeFigure(db, record, { payload: proposed, document_ids: [documentId = null] }) {
  const { table, row } = record
  const { payload, existing } = await figurePayload(db, record, proposed, { applying: true })
  if (payload.value === null) return db.query(`DELETE FROM gov_figures WHERE id = $1`, [existing.id])
  const { figure_id: _, quote, position, ...columns } = payload
  const link = linkOf(table)
  const read = quote ? { document_id: documentId } : {}
  if (columns.label) {
    const { place } = await one(
      db,
      `SELECT coalesce((SELECT position FROM gov_figures WHERE ${link} = $1 AND label = $2 LIMIT 1),
                       (SELECT max(position) + 1 FROM gov_figures WHERE ${link} = $1), 0) AS place`,
      [row.id, columns.label]
    )
    columns.position = place
  }
  const figure = existing
    ? await update(db, 'gov_figures', existing.id, { ...columns, ...read, updated_at: new Date() })
    : await insert(db, 'gov_figures', { [link]: row.id, ...columns, ...read })
  if (position === undefined) return
  const taken = await one(db, `SELECT 1 FROM gov_figures WHERE ${link} = $1 AND label <> $2 AND position = $3 LIMIT 1`, [row.id, figure.label, position])
  if (taken) await db.query(`UPDATE gov_figures SET position = position + 1 WHERE ${link} = $1 AND label <> $2 AND position >= $3`, [row.id, figure.label, position])
  await db.query(`UPDATE gov_figures SET position = $3 WHERE ${link} = $1 AND label = $2`, [row.id, figure.label, position])
}
