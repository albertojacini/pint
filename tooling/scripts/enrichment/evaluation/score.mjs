/**
 * Scores what Enrichment read against a gold file: for each read field of the
 * field list (../fields.mjs), how many values it found, how many of them are
 * right, which are wrong, and which it did not find where the gold has one.
 * Generic over the field list: a read field added there is scored with no
 * change here. Judged fields (icons) are not scored: they are reviewed by
 * sight on the contact sheet. Nor are open-ended ones (figures, changes, artifacts), which have no
 * complete right answer.
 *
 * A gold file (gold/<entity>--<root>.json) is, for one Entity and one root
 * Category, the records whose read fields are known:
 *   { entity, rootCategory, note?, records: [{ kind, title, names, fields }] }
 *   kind: 'provision' | 'initiative'. title, names: how the record is
 *     matched (below). fields: { <field>: the right value, as the Edit's
 *     payload sets it on the column ('YYYY-MM-DD' for a day; targets as
 *     [{ provision: <the Provision's slug>, effect }]), or "not stated"
 *     when no Document states it }. A field left out is not known yet and is
 *     not scored.
 *
 * Matching is by name, as the Inventory's evaluation does: a gold record
 * answers to the first record of its kind whose title is its title or one of
 * its names, ignoring case, accents and punctuation.
 *
 * Per field, on each matched record the gold has a value or "not stated" for:
 *   found     Enrichment read a value
 *   right     found, and the gold's value. A composed field (a description)
 *             has no one right wording: it is scored on presence only, right
 *             whenever the gold has a description, whatever the words (the
 *             gold may hold a reference text for the reader). A structured
 *             value (costs, targets) is compared whatever the order of its
 *             keys and of its lists.
 *   wrong     found, and not the gold's value; or any value where the gold
 *             says "not stated" (a value no Document states)
 *   notFound  no value read where the gold has one. No value where the gold
 *             says "not stated" is right, and is not counted.
 *   A record's "not stated" (its Gap was not applicable) is not a value
 *   found: right, and not counted, where the gold says "not stated"; wrong
 *   where the gold has a value; never a miss.
 *   unread    no Gap at all: the record had the field already, so Enrichment
 *             never read it. Neither found nor missed.
 */

import { FIELDS } from '../fields.mjs'

/** The gold's value of a field no Document states. */
export const NOT_STATED = 'not stated'

const normalize = (name) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

// A value as one string, whatever the order of an object's keys or of a list's items.
const canonical = (v) =>
  Array.isArray(v)
    ? `[${v.map(canonical).sort().join(',')}]`
    : v && typeof v === 'object'
      ? `{${Object.keys(v)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`)
          .join(',')}}`
      : JSON.stringify(v)

const isRight = (f, value, expected) => expected !== NOT_STATED && (f.composed || canonical(value) === canonical(expected))

/**
 * @param gold the parsed gold file ({ records })
 * @param records what Enrichment read, for the Entity's records under the
 *   root: [{ kind, title, fields: { <field>: value } }], a field's value being
 *   that of its latest Gap: the value proposed or confirmed, "not stated"
 *   when not applicable, null when the Gap has none (not found, waiting,
 *   still open); a field with no Gap is left out (command.mjs, loadReadings).
 * @param fields the field list, ../fields.mjs by default.
 * @returns {{ fields: { record, field, found, right, wrong: {title, gold, value}[],
 *   notFound: {title, gold}[], unread: {title, gold}[] }[], unmatched: object[] }}
 *   unmatched: the gold records no record answers to.
 */
export function score(gold, records, fields = FIELDS) {
  const pairs = gold.records.map((entry) => {
    const names = new Set([entry.title, ...entry.names].map(normalize))
    return { entry, record: records.find((r) => r.kind === entry.kind && names.has(normalize(r.title))) }
  })
  return {
    fields: fields
      .filter((f) => f.kind === 'read' && !f.openEnded)
      .map((f) => {
        const tally = { record: f.record, field: f.field, found: 0, right: 0, wrong: [], notFound: [], unread: [] }
        for (const { entry, record } of pairs) {
          const expected = entry.fields[f.field]
          if (entry.kind !== f.record || !record || expected === undefined) continue
          const value = record.fields[f.field]
          if (value === undefined) tally.unread.push({ title: record.title, gold: expected })
          else if (value === null) {
            if (expected !== NOT_STATED) tally.notFound.push({ title: record.title, gold: expected })
          } else if (value === NOT_STATED) {
            // Enrichment says no Document states it: no miss, and right where the gold agrees.
            if (expected !== NOT_STATED) tally.wrong.push({ title: record.title, gold: expected, value })
          } else {
            tally.found++
            if (isRight(f, value, expected)) tally.right++
            else tally.wrong.push({ title: record.title, gold: expected, value })
          }
        }
        return tally
      }),
    unmatched: pairs.filter((p) => !p.record).map((p) => p.entry),
  }
}
