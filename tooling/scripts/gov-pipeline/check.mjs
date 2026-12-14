/**
 * The rules on Candidates that the tables do not enforce. Broken, they make a
 * later match ambiguous or a create Edit thin. (A duplicate key and an unknown
 * verdict cannot be stored at all.)
 */

import { findCandidates, ACCEPTED_VERDICTS, PROVISION_STATUSES, INITIATIVE_STATUSES, NOT_ONE } from './pipeline.mjs'

// What an accepted Candidate of each kind is called, and the statuses it can have.
const KINDS = {
  provision: ['Provision', PROVISION_STATUSES],
  initiative: ['Initiative', INITIATIVE_STATUSES],
}

/**
 * Check every Candidate of an Entity.
 * @param {{ entity: string }} options  id, slug or name.
 * @returns {Promise<string[]>} one line per problem, by Candidate key; empty when sound.
 */
export async function checkCandidates(db, { entity }) {
  const candidates = (await findCandidates(db, { entity })).sort((a, b) => a.key.localeCompare(b.key))
  const accepted = (c) => ACCEPTED_VERDICTS.includes(c.verdict)
  const problems = []

  for (const c of candidates) {
    if (!c.reason) problems.push(`${c.key}: no reason`)
    const [name, statuses] = KINDS[c.kind]
    if (accepted(c)) {
      if (!c.tagline) problems.push(`${c.key}: an accepted ${name} without a tagline`)
      if (!statuses.includes(c.status)) problems.push(`${c.key}: an accepted ${name} with status "${c.status}"`)
    }
    if (Object.values(NOT_ONE).includes(c.verdict) && c.verdict !== NOT_ONE[c.kind]) {
      problems.push(`${c.key}: a ${c.kind} Candidate with verdict "${c.verdict}"`)
    }
    if (c.parent_key && c.kind === 'initiative') {
      problems.push(`${c.key}: an Initiative has no parent`)
    } else if (c.parent_key) {
      const parent = candidates.find((p) => p.kind === c.kind && p.key === c.parent_key)
      if (!parent) problems.push(`${c.key}: parent "${c.parent_key}" does not exist`)
      else if (!accepted(parent)) problems.push(`${c.key}: parent "${c.parent_key}" is not accepted`)
    }
  }

  // A name two accepted Candidates answer to makes a later match ambiguous.
  const owner = new Map()
  for (const c of candidates.filter(accepted)) {
    for (const name of [c.title, ...c.names]) {
      const id = `${c.kind}/${name.toLowerCase()}`
      if (owner.has(id) && owner.get(id) !== c.key) {
        problems.push(`"${name}": answered to by ${owner.get(id)} and ${c.key}`)
      }
      owner.set(id, c.key)
    }
  }
  return problems
}
