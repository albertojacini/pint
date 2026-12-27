/**
 * The fields Enrichment fills: a rule kept in git, like the Category tree
 * (docs/adr/0001-prod-is-the-source-of-truth.md). A Pass makes one Gap per
 * field here on each record of the kind it applies to, when the field is
 * empty on the record, or filled and out of date. Adding a field is adding an
 * entry (and, for a judged one, its rubric in the skill), not a new pipeline.
 * Vocabulary: GLOSSARY.md, "Pipeline".
 *
 * Each entry:
 *   field: the record's column, and the name of its Gaps.
 *   record: 'provision' | 'initiative', the kind of record it applies to.
 *   kind: 'read', a fact a Document states (a miss is "not found", with the
 *     Documents consulted); or 'judged', a choice by Pint's rules (needs no
 *     Document; a miss is "no fit", with what is missing described).
 *   outOfDate: (record) => boolean, when a filled value is to be checked
 *     again by a repeated Pass; null if it never goes out of date.
 *   recheckEmpty: an empty value is looked for again on every Pass while
 *     outOfDate holds, whatever an earlier Pass found (a status: a thing not
 *     over can start or end any day). Without it, an empty value not found
 *     is looked for again only in new or changed Documents.
 *   notApplicable: (record) => string | null, the reason the field does not
 *     apply to the record, or null; null for a field that always applies.
 *   composed: a read field written from its Documents rather than quoted (a
 *     description, a tagline): it cites Documents, with no quote.
 *   openEnded: a read field that is never complete (a record can always have one
 *     more Figure): whatever it holds, it is looked at again on the terms of
 *     a "not found", and also when the record's relevance changes, which
 *     decides whether it applies. One that is out of date (a series of
 *     `artifacts` that ends before the last full year) is looked at again on
 *     every Pass while it applies.
 *   vocabulary: a judged field's closed set, whose change reopens its "no
 *     fit" Gaps (the module's path from the repo root).
 *   rubric: the skill's step file that says how to fill it.
 *   rubricVersion: a judged field's rubric as a number, raised when the rubric
 *     changes: a value judged under another version is out of date. Such a
 *     field always has a value, so it is never no fit or not applicable.
 *
 * `targets` is not a column: it is the Initiative's gov_initiative_provisions
 * rows, read as [{ provision_id, effect }] (null when it has none), and each
 * target found is its own `target` Edit (../research/edits.mjs). `figures` is
 * the same on both kinds of record: its gov_figures rows, read as [{ label,
 * value, unit, standing, day }], each a `figure` Edit; and so is `changes`, its
 * gov_changes rows, each a `change` Edit; and `artifacts`, its kno_artifacts rows, each an
 * `artifact` Edit. How the rows of a field
 * become Edits is in the store (ROW_FIELDS).
 *
 * A read field's outcomes rest on the record's Documents (its sources), the
 * Documents consulted for its Gap, and its status: a "not found" or "not
 * applicable" is looked at again by a later Pass only when a Document was
 * added, one consulted has changed, or the status moved (store.mjs, basisOf).
 */

import { isoDay } from '../db/sql.mjs'

// Today, as YYYY-MM-DD.
const today = () => new Date().toISOString().slice(0, 10)

// Still to come: a planned day, which an extension or an early end may move.
const planned = (v) => v != null && isoDay(v) > today()

// A record whose life is over: no read field of it goes out of date.
const PROVISION_OVER = ['ended']
const INITIATIVE_OVER = ['delivered', 'dropped']
// An Initiative not yet over, whose end date cannot be stated yet.
const INITIATIVE_UNDER_WAY = ['announced', 'planned', 'in_progress']

/** The lowest level of relevance whose records get the open-ended fields. */
export const RESEARCHED_FROM = 3

// A field of rows kept only on records at the upper levels of relevance. A
// record judged in a Pass gets its Gap from the next one.
const openEnded = (field, record) => ({
  field,
  record,
  kind: 'read',
  openEnded: true,
  outOfDate: null,
  notApplicable: (r) =>
    r.relevance === null ? 'relevance not judged yet' : r.relevance < RESEARCHED_FROM ? `relevance ${r.relevance}: researched from level ${RESEARCHED_FROM}` : null,
  rubric: '.claude/skills/enrichment-pass/read.md',
})

// The last day of a period of a series: a year, a quarter, a month or a day.
function endOf(period) {
  const [year, part, day] = period.split('-')
  if (day) return period
  const month = !part ? 12 : part.startsWith('Q') ? Number(part.slice(1)) * 3 : Number(part)
  return new Date(Date.UTC(Number(year), month, 0)).toISOString().slice(0, 10)
}

// Whether an Artifact is a series that ends before the last full year does.
const seriesBehind = ({ type, content }) =>
  type === 'series' && endOf(content.rows.at(-1).period) < `${Number(today().slice(0, 4)) - 1}-12-31`

/** The version of the relevance rubric: raise it whenever the rubric in judge-relevance.md changes. */
export const RELEVANCE_RUBRIC = 1

const relevance = (record) => ({
  field: 'relevance',
  record,
  kind: 'judged',
  outOfDate: null,
  notApplicable: null,
  rubricVersion: RELEVANCE_RUBRIC,
  rubric: '.claude/skills/enrichment-pass/judge-relevance.md',
})

export const FIELDS = [
  {
    field: 'icon',
    record: 'provision',
    kind: 'judged',
    outOfDate: null,
    notApplicable: null,
    vocabulary: 'app/src/lib/icons/vocabulary.mjs',
    rubric: '.claude/skills/enrichment-pass/judge-icon.md',
  },
  // How much of the Entity's public life it takes up, 1 to 4. A record that is over keeps its own.
  relevance('provision'),
  relevance('initiative'),
  // Status, when the Inventory left it empty; checked again, found or not, while the record is not over.
  {
    field: 'status',
    record: 'provision',
    kind: 'read',
    outOfDate: (r) => !PROVISION_OVER.includes(r.status),
    recheckEmpty: true,
    notApplicable: null,
    rubric: '.claude/skills/enrichment-pass/read.md',
  },
  {
    field: 'status',
    record: 'initiative',
    kind: 'read',
    outOfDate: (r) => !INITIATIVE_OVER.includes(r.status),
    recheckEmpty: true,
    notApplicable: null,
    rubric: '.claude/skills/enrichment-pass/read.md',
  },
  { field: 'starts_on', record: 'provision', kind: 'read', outOfDate: null, notApplicable: null, rubric: '.claude/skills/enrichment-pass/read.md' },
  // A planned end is checked again until it has passed.
  {
    field: 'ends_on',
    record: 'provision',
    kind: 'read',
    outOfDate: (r) => planned(r.ends_on),
    notApplicable: null,
    rubric: '.claude/skills/enrichment-pass/read.md',
  },
  { field: 'started_on', record: 'initiative', kind: 'read', outOfDate: null, notApplicable: null, rubric: '.claude/skills/enrichment-pass/read.md' },
  // The deadline the Entity is committed to today: checked again until the
  // Initiative is over, and a postponement found replaces it.
  {
    field: 'target_on',
    record: 'initiative',
    kind: 'read',
    outOfDate: (r) => !INITIATIVE_OVER.includes(r.status),
    notApplicable: null,
    rubric: '.claude/skills/enrichment-pass/read.md',
  },
  {
    field: 'ended_on',
    record: 'initiative',
    kind: 'read',
    outOfDate: (r) => planned(r.ended_on),
    notApplicable: (r) => (INITIATIVE_UNDER_WAY.includes(r.status) ? `${r.status.replace('_', ' ')}: it has not ended` : null),
    rubric: '.claude/skills/enrichment-pass/read.md',
  },
  // The day the Administration first named the end state, when the Inventory
  // left it empty. Its Edit also sets the Administration in office that day.
  { field: 'first_named_on', record: 'initiative', kind: 'read', outOfDate: null, notApplicable: null, rubric: '.claude/skills/enrichment-pass/read.md' },
  // The Entity's own share committed today (a revision found replaces it), and
  // what was spent: checked again until the Initiative is over.
  {
    field: 'planned_cost',
    record: 'initiative',
    kind: 'read',
    outOfDate: (r) => !INITIATIVE_OVER.includes(r.status),
    notApplicable: null,
    rubric: '.claude/skills/enrichment-pass/read.md',
  },
  {
    field: 'actual_cost',
    record: 'initiative',
    kind: 'read',
    outOfDate: (r) => !INITIATIVE_OVER.includes(r.status),
    notApplicable: null,
    rubric: '.claude/skills/enrichment-pass/read.md',
  },
  // The Provisions it creates, changes or ends, when it has none yet.
  { field: 'targets', record: 'initiative', kind: 'read', outOfDate: null, notApplicable: null, rubric: '.claude/skills/enrichment-pass/read.md' },
  // Its numbers: the terms and extents citizens would cite.
  openEnded('figures', 'provision'),
  openEnded('figures', 'initiative'),
  // Its timeline: the steps of the effort, and the terms and commitments that moved.
  openEnded('changes', 'provision'),
  openEnded('changes', 'initiative'),
  // Its tables: data over periods or categories, looked at again while a series is behind.
  { ...openEnded('artifacts', 'provision'), outOfDate: (r) => !PROVISION_OVER.includes(r.status) && r.artifacts.some(seriesBehind) },
  { ...openEnded('artifacts', 'initiative'), outOfDate: (r) => !INITIATIVE_OVER.includes(r.status) && r.artifacts.some(seriesBehind) },
  // Composed from the cited Documents, not quoted. A tagline the Inventory or
  // the user has set is left alone.
  { field: 'tagline', record: 'provision', kind: 'read', composed: true, outOfDate: null, notApplicable: null, rubric: '.claude/skills/enrichment-pass/read.md' },
  { field: 'tagline', record: 'initiative', kind: 'read', composed: true, outOfDate: null, notApplicable: null, rubric: '.claude/skills/enrichment-pass/read.md' },
  { field: 'description', record: 'provision', kind: 'read', composed: true, outOfDate: null, notApplicable: null, rubric: '.claude/skills/enrichment-pass/read.md' },
  { field: 'description', record: 'initiative', kind: 'read', composed: true, outOfDate: null, notApplicable: null, rubric: '.claude/skills/enrichment-pass/read.md' },
]

/** The table of each kind of record. */
export const TABLE_OF = { provision: 'gov_provisions', initiative: 'gov_initiatives' }

/** A field of the list by the table it is on and its name. Throws when there is none. */
export function fieldOf(table, field) {
  const entry = FIELDS.find((f) => TABLE_OF[f.record] === table && f.field === field)
  if (!entry) throw new Error(`No Enrichment field "${field}" on ${table}`)
  return entry
}
