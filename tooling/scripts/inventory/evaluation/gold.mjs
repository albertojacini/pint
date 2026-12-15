/**
 * The draft gold file from the old pipeline's Candidates: what `pnpm
 * evaluation export-gold` writes. Pure: the rows are read in cli.mjs.
 */

// Old Verdicts in the new words: GLOSSARY.md, "Verdict". unresolved was never
// a Verdict: those entries are left for the maintainer to settle.
const VERDICTS = {
  new: (kind) => kind,
  'same-as-existing': (kind) => kind,
  'not-a-provision': () => 'neither',
  'not-an-initiative': () => 'neither',
  'other-entity': () => 'other-entity',
  unresolved: () => null,
}

/**
 * The gold entries of a root from an Entity's old Candidates. A Candidate
 * whose record's Category is under another root is left out. One with no
 * Category is kept: old Candidates have no Category of their own, only their
 * record's, so nothing says it is under another root.
 * @param {{ key, title, names, kind, verdict, category: string|null, reason, notes }[]} rows
 *   category: the key of the Category of the Candidate's record, if any.
 * @param {Set<string>} under  the keys of the root and every Category beneath it.
 */
export const goldEntries = (rows, under) =>
  rows
    .filter((row) => row.category === null || under.has(row.category))
    .map((row) => ({
      key: row.key,
      title: row.title,
      names: row.names,
      kind: row.kind,
      verdict: VERDICTS[row.verdict](row.kind),
      category: row.category,
      reason: row.reason,
      notes: row.notes,
    }))
