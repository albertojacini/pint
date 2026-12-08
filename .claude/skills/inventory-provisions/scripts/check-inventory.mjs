/**
 * Checks an Inventory file for the mistakes that break matching and linking.
 * Usage: node check-inventory.mjs <path to an inventory .mjs>
 * Prints "no problems", or throws listing every problem.
 */
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const RESOLUTIONS = ['new', 'same-as-existing', 'not-a-provision', 'other-entity', 'unresolved']
const STATUSES = ['planned', 'active', 'suspended', 'ended']

const { candidates, initiativeLeads, sources } = await import(pathToFileURL(resolve(process.argv[2])).href)
const problems = []
const isProvision = (c) => c.resolution === 'new' || c.resolution === 'same-as-existing'
const keys = new Set()

for (const c of candidates) {
  if (keys.has(c.key)) problems.push(`${c.key}: duplicate key`)
  keys.add(c.key)
  if (!RESOLUTIONS.includes(c.resolution)) problems.push(`${c.key}: unknown resolution "${c.resolution}"`)
  if (!c.reason) problems.push(`${c.key}: no reason`)
  if (isProvision(c) && !c.tagline) problems.push(`${c.key}: a Provision without a tagline`)
  if (isProvision(c) && !STATUSES.includes(c.status)) problems.push(`${c.key}: a Provision with status "${c.status}"`)
}

for (const c of candidates) {
  const parent = c.parent && candidates.find((x) => x.key === c.parent)
  if (c.parent && !parent) problems.push(`${c.key}: parent "${c.parent}" does not exist`)
  if (parent && !isProvision(parent)) problems.push(`${c.key}: parent "${c.parent}" is not a Provision`)
  for (const s of c.sources) if (!sources[s]) problems.push(`${c.key}: unknown source "${s}"`)
}

// A name two Provisions answer to makes a later match ambiguous.
const owner = new Map()
for (const c of candidates.filter(isProvision)) {
  for (const name of [c.title, ...c.names]) {
    const k = name.toLowerCase()
    if (owner.has(k) && owner.get(k) !== c.key) problems.push(`"${name}": answered to by ${owner.get(k)} and ${c.key}`)
    owner.set(k, c.key)
  }
}

for (const l of initiativeLeads) {
  if (l.touches && !keys.has(l.touches)) problems.push(`Lead "${l.title}": touches "${l.touches}", which does not exist`)
  for (const s of l.sources) if (!sources[s]) problems.push(`Lead "${l.title}": unknown source "${s}"`)
}

if (problems.length) throw new Error(`Inventory is inconsistent:\n${problems.map((p) => `  - ${p}`).join('\n')}`)
console.log(`no problems: ${candidates.length} entries, ${candidates.filter(isProvision).length} Provisions, ${initiativeLeads.length} leads`)
