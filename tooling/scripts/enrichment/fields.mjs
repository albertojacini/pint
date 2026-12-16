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
 *   notApplicable: (record) => string | null, the reason the field does not
 *     apply to the record, or null; null for a field that always applies.
 *   vocabulary: a judged field's closed set, whose change reopens its "no
 *     fit" Gaps (the module's path from the repo root).
 *   rubric: the skill's step file that says how to fill it.
 */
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
]

/** The table of each kind of record. */
export const TABLE_OF = { provision: 'gov_provisions', initiative: 'gov_initiatives' }

/** A field of the list by the table it is on and its name. Throws when there is none. */
export function fieldOf(table, field) {
  const entry = FIELDS.find((f) => TABLE_OF[f.record] === table && f.field === field)
  if (!entry) throw new Error(`No Enrichment field "${field}" on ${table}`)
  return entry
}
