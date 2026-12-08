/**
 * Inventory loader
 *
 * An Inventory (data/inventory/<entity>.mjs) records what an Entity's
 * Provisions are; provisions-data.mjs holds their descriptive fields. This
 * merges the two into the list the seeders and the integrity checks use:
 *
 * - a 'new' Candidate becomes a thin Provision (title, tagline, status, parent);
 * - a 'same-as-existing' Candidate must match a Provision in provisions-data.mjs
 *   by entity and title, and gives it its parent;
 * - every other resolution is not a Provision and is left out.
 *
 * The Candidate's key becomes the slug. Its names are not loaded: the model
 * has no field for them yet.
 */

import { readdirSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { loadData } from './data-loader.mjs'

const INVENTORY_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'inventory')

/**
 * @param {Array} provisions - provisions-data.mjs
 * @param {{ entity: string, candidates: Array }} inventory
 * @returns {Array} a new list: the provisions, completed and extended by the inventory
 */
export function mergeInventory(provisions, { entity, candidates }) {
  const isProvision = (c) => c.resolution === 'new' || c.resolution === 'same-as-existing'
  const titleByKey = new Map(candidates.filter(isProvision).map((c) => [c.key, c.title]))
  const parentTitle = (c) => {
    if (!c.parent) return undefined
    if (!titleByKey.has(c.parent)) throw new Error(`Inventory "${c.key}": parent "${c.parent}" is not a Provision`)
    return titleByKey.get(c.parent)
  }

  const merged = provisions.map((p) => ({ ...p }))
  const seeded = (title) => merged.find((p) => p.entity === entity && p.title === title)

  for (const candidate of candidates.filter(isProvision)) {
    const existing = seeded(candidate.title)
    if (candidate.resolution === 'same-as-existing') {
      if (!existing) throw new Error(`Inventory "${candidate.key}": no seeded Provision titled "${candidate.title}"`)
      existing.slug = candidate.key
      existing.parent = parentTitle(candidate) ?? existing.parent
    } else {
      if (existing) throw new Error(`Inventory "${candidate.key}": "${candidate.title}" is already seeded, so it is not new`)
      merged.push({
        entity,
        title: candidate.title,
        slug: candidate.key,
        tagline: candidate.tagline,
        status: candidate.status,
        parent: parentTitle(candidate),
        types: [],
      })
    }
  }
  return merged
}

/** provisions-data.mjs merged with every Inventory in data/inventory. */
export async function loadProvisions() {
  let { provisions } = await loadData('provisions-data.mjs')
  for (const file of readdirSync(INVENTORY_DIR).filter((f) => f.endsWith('.mjs')).sort()) {
    provisions = mergeInventory(provisions, await import(join(INVENTORY_DIR, file)))
  }
  return provisions
}
