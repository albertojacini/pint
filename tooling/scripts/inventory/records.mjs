/**
 * What the pipelines know of the records Pint shows, a Provision or an
 * Initiative: their tables, statuses and names. It imports nothing, so the
 * Inventory's store and the Edits module, which use each other, both can.
 */

// The statuses a record of each kind can have: the scripts' copy of
// PROVISION_STATUSES and INITIATIVE_STATUSES in app/src/lib/domain/government.ts.
export const STATUSES = {
  provision: ['planned', 'active', 'suspended', 'ended'],
  initiative: ['announced', 'planned', 'in_progress', 'delivered', 'dropped'],
}

// A Verdict that gets a record -> the table the record is in, and the column
// that points at the record, on a Candidate and in gov_record_documents.
export const RECORD_OF = {
  provision: { table: 'gov_provisions', link: 'provision_id' },
  initiative: { table: 'gov_initiatives', link: 'initiative_id' },
}

// The table a record is in -> its kind, as a Candidate's Verdict and a polymorphic type.
export const KIND_OF = { gov_provisions: 'provision', gov_initiatives: 'initiative' }

// gov_provisions.tagline takes at most 100 characters; an Initiative's is held to the same line.
export const TAGLINE_MAX = 100

/** A name as names are compared: whatever its case. */
export const folded = (name) => name.trim().toLowerCase()

/**
 * The other names of a record: those given, each once whatever its case, in
 * the order given, without the record's own title.
 */
export function otherNames(names, title) {
  const seen = new Set([folded(title)])
  return names.map((n) => n.trim()).filter((n) => n && !seen.has(folded(n)) && seen.add(folded(n)))
}
