/**
 * The `artifact` Edit's rules: what the one table of an Artifact may hold,
 * and how it is written (kno_artifacts). Used by edits.mjs, which proposes
 * and applies it. Vocabulary: GLOSSARY.md, "Artifact". Field meanings:
 * app/src/lib/db/schema/knowledge.ts.
 */

import { all, insert, update, isoDay, isDay, same } from '../db/sql.mjs'
import { KIND_OF } from '../inventory/records.mjs'

/** How a table is best drawn. */
export const ARTIFACT_TYPES = ['series', 'breakdown', 'table']

/** The largest table that is still one table or one chart. */
export const MAX_ROWS = 200
export const MAX_COLUMNS = 12
/** A cell is a number or a few words, never prose. */
export const MAX_CELL = 200

/** The key of the column that says the period of each row of a series. */
export const PERIOD = 'period'
// A year, a quarter, a month or a day: they sort as text among their own kind.
const PERIODS = [/^\d{4}$/, /^\d{4}-Q[1-4]$/, /^\d{4}-(0[1-9]|1[0-2])$/, /^\d{4}-\d{2}-\d{2}$/]

const COLUMNS = ['title', 'description', 'type', 'content', 'as_of', 'note']

/** Whether an artifact Edit states nothing a Document shows: it removes an Artifact. */
export const artifactNeedsNoDocument = (payload) => payload.content === null

// The column of gov_record_artifacts that holds a record of a table.
const linkOf = (table) => `${KIND_OF[table]}_id`

const isText = (v) => typeof v === 'string' && v.trim() !== ''

/**
 * Check a table: { columns: [{ key, label, unit? }], rows: [{ key: value }] },
 * drawn as `type`. A value is a number, a few words, or null where the
 * Documents say nothing. Every row has the declared columns and no other; a
 * column with a unit holds numbers. A series has a column `period` whose
 * periods are all of one kind, in order, none twice; a series and a breakdown
 * have a column of numbers.
 */
export function checkTable(type, content) {
  if (!ARTIFACT_TYPES.includes(type)) throw new Error(`type "${type}": one of ${ARTIFACT_TYPES.join(', ')}`)
  const { columns, rows, ...rest } = content ?? {}
  if (!Array.isArray(columns) || !Array.isArray(rows) || Object.keys(rest).length) throw new Error('The content of an Artifact is { columns, rows }')
  if (!rows.length) throw new Error('An Artifact has rows')
  if (rows.length > MAX_ROWS || columns.length > MAX_COLUMNS) {
    throw new Error(`${rows.length} rows by ${columns.length} columns: an Artifact is one table of at most ${MAX_ROWS} by ${MAX_COLUMNS}`)
  }
  if (columns.length < 2) throw new Error('An Artifact has at least two columns')
  for (const { key, label, unit, ...more } of columns) {
    if (!/^[a-z][a-z0-9_]*$/.test(key ?? '')) throw new Error(`column key "${key}": lower case letters, digits and _`)
    if (!isText(label)) throw new Error(`column ${key} has no label`)
    if (unit !== undefined && !isText(unit)) throw new Error(`column ${key}: a unit is text, or left out`)
    if (Object.keys(more).length) throw new Error(`column ${key} has key, label and unit: not ${Object.keys(more).join(', ')}`)
  }
  const keys = columns.map((c) => c.key)
  if (new Set(keys).size !== keys.length) throw new Error('Two columns have the same key')

  rows.forEach((row, i) => {
    const missing = keys.filter((k) => !Object.hasOwn(row, k))
    const extra = Object.keys(row).filter((k) => !keys.includes(k))
    if (missing.length || extra.length) {
      throw new Error(`Row ${i + 1} does not match the columns: ${[missing.length && `no ${missing.join(', ')}`, extra.length && `undeclared ${extra.join(', ')}`].filter(Boolean).join('; ')}`)
    }
    for (const { key, unit } of columns) {
      const v = row[key]
      if (v === null) continue
      if (!Number.isFinite(v) && !(isText(v) && v.length <= MAX_CELL)) throw new Error(`Row ${i + 1}, ${key}: a number, a text of at most ${MAX_CELL} characters, or null`)
      if (unit && typeof v !== 'number') throw new Error(`Row ${i + 1}, ${key}: ${JSON.stringify(v)} is not a number, and the column is in ${unit}`)
    }
  })

  const hasNumbers = columns.some((c) => c.key !== PERIOD && rows.some((r) => typeof r[c.key] === 'number') && rows.every((r) => typeof r[c.key] !== 'string'))
  if (type !== 'table' && !hasNumbers) throw new Error(`A ${type} has a column of numbers`)
  if (type === 'series') {
    if (!keys.includes(PERIOD)) throw new Error(`A series has a column "${PERIOD}"`)
    const periods = rows.map((r) => r[PERIOD])
    if (!PERIODS.some((form) => periods.every((p) => typeof p === 'string' && form.test(p)))) {
      throw new Error('The periods of a series are all years (2024), quarters (2024-Q1), months (2024-01) or days, as text')
    }
    if (periods.some((p) => p.length === 10 && !isDay(p))) throw new Error('A period of a series is not a day of the calendar')
    if (periods.some((p, i) => i && p <= periods[i - 1])) throw new Error('The periods of a series go from the first to the last, none twice')
  }
}

/** Check what an Artifact says, whole. */
export function checkArtifact({ title, description = null, type, content, as_of, note }) {
  if (!isText(title)) throw new Error('An Artifact has a title')
  if (description !== null && !isText(description)) throw new Error('A description is text, or left out')
  if (!isText(note)) throw new Error('An Artifact has a note on how its table was built')
  if (!isDay(as_of)) throw new Error(`as_of "${as_of}" is not a day as YYYY-MM-DD`)
  if (as_of > new Date().toISOString().slice(0, 10)) throw new Error(`as_of ${as_of} is still to come`)
  checkTable(type, content)
}

/** Whether two titles name the same Artifact of a record. */
export const sameTitle = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** The Artifacts of a record, by title. */
export const artifactsOf = (db, { table, row }) =>
  all(db, `SELECT a.* FROM kno_artifacts a JOIN gov_record_artifacts l ON l.artifact_id = a.id WHERE l.${linkOf(table)} = $1 ORDER BY a.title, a.id`, [row.id])

/**
 * Check an artifact Edit on a record. Its payload is one of
 *   { title, description?, type, content, as_of, note }  creates an Artifact;
 *   { artifact_id, content, as_of, note, ...others that change }  replaces its
 *     content, whole: the Artifact and its link stay;
 *   { artifact_id, content: null }                       removes one.
 * Refused when the table breaks a rule (checkTable), when the record has
 * another Artifact of the title, when it writes nothing, and, while proposing,
 * when another artifact Edit of the same one waits.
 * @param {{ table, row }} record
 * @param {{ applying?: boolean }} options
 * @returns {{ payload, existing }}  the payload as stored, and the row it changes, if any.
 */
export async function artifactPayload(db, record, payload, { applying = false } = {}) {
  const { row } = record
  const unknown = Object.keys(payload).filter((f) => !['artifact_id', ...COLUMNS].includes(f))
  if (unknown.length) throw new Error(`An artifact Edit sets ${COLUMNS.join(', ')}, with artifact_id: not ${unknown.join(', ')}`)
  const { artifact_id, ...given } = payload
  const has = await artifactsOf(db, record)
  const existing = has.find((a) => a.id === artifact_id)
  if (artifact_id && !existing) throw new Error(`${row.title} has no Artifact ${artifact_id}`)

  if (given.content === null) {
    if (!existing) throw new Error('An Artifact is removed by its artifact_id')
    if (!applying) await refuseWaiting(db, row, { artifact_id })
    return { payload: { artifact_id, content: null }, existing }
  }

  if (existing) for (const f of ['content', 'as_of', 'note']) if (given[f] === undefined) throw new Error(`Replacing an Artifact gives its whole content, with as_of and note: no ${f}`)
  const artifact = { ...Object.fromEntries(COLUMNS.map((c) => [c, isoDay(existing?.[c]) ?? null])), ...given }
  checkArtifact(artifact)
  const twin = has.find((a) => a !== existing && sameTitle(a.title, artifact.title))
  if (twin) throw new Error(`${row.title} already has an Artifact "${twin.title}": replace its content (artifact_id) ${twin.id}`)
  if (existing && COLUMNS.every((c) => same(isoDay(existing[c]), artifact[c]))) throw new Error(`An artifact Edit that writes nothing: "${existing.title}" of ${row.title} is already so`)
  if (!applying) await refuseWaiting(db, row, { artifact_id, title: artifact.title })
  return { payload: existing ? payload : artifact, existing }
}

// Refuse a second Edit of one Artifact while the first waits.
async function refuseWaiting(db, row, { artifact_id, title }) {
  const waiting = await all(db, `SELECT id, payload FROM research_edits WHERE operation = 'artifact' AND target_id = $1 AND state IN ('pending', 'approved')`, [row.id])
  const twin = waiting.find(({ payload }) => (artifact_id ? payload.artifact_id === artifact_id : !payload.artifact_id && sameTitle(payload.title, title)))
  if (twin) throw new Error(`${row.title} already has an artifact Edit waiting for "${title ?? artifact_id}" (${twin.id})`)
}

/**
 * Write an approved artifact Edit, checked again as the record is now. The
 * Edit's Documents are those its table was built from, so they take the place
 * of the ones a replaced table cited.
 */
export async function writeArtifact(db, record, { payload: proposed, document_ids: documentIds }) {
  const { payload, existing } = await artifactPayload(db, record, proposed, { applying: true })
  if (payload.content === null) return db.query(`DELETE FROM kno_artifacts WHERE id = $1`, [existing.id])
  const { artifact_id: _, ...columns } = payload
  const { id } = existing ? await update(db, 'kno_artifacts', existing.id, columns) : await insert(db, 'kno_artifacts', columns)
  if (!existing) await insert(db, 'gov_record_artifacts', { [linkOf(record.table)]: record.row.id, artifact_id: id })
  await db.query(`DELETE FROM kno_artifact_sources WHERE artifact_id = $1`, [id])
  for (const documentId of new Set(documentIds)) await insert(db, 'kno_artifact_sources', { artifact_id: id, document_id: documentId })
}

/** Before a record is merged into another: of two Artifacts of one title, keep the one with the later data, the survivor's when alike. */
export async function dropRepeatedArtifacts(db, from, to) {
  const kept = await artifactsOf(db, to)
  for (const a of await artifactsOf(db, from)) {
    const twin = kept.find((k) => sameTitle(k.title, a.title))
    if (twin) await db.query(`DELETE FROM kno_artifacts WHERE id = $1`, [isoDay(a.as_of) > isoDay(twin.as_of) ? twin.id : a.id])
  }
}

/** Delete the Artifacts of a record about to be deleted: only their link would go with it. */
export const deleteArtifacts = (db, table, recordId) =>
  db.query(`DELETE FROM kno_artifacts WHERE id IN (SELECT artifact_id FROM gov_record_artifacts WHERE ${linkOf(table)} = $1)`, [recordId])
