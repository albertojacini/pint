/**
 * Seed integrity checks
 *
 * Pure checks over the seed data, run before anything is written. They catch
 * the mistakes the database cannot: a status that contradicts the dates, a
 * misspelled reference, a parent in another entity.
 *
 * Each check returns a list of messages; checkSeedIntegrity collects them all
 * so one run reports every problem.
 */

/**
 * @param {object} data
 * @param {Array} data.provisions - provisions-data.mjs
 * @param {Array} data.initiatives - initiatives-data.mjs
 * @param {Array} data.changes - changes-data.mjs
 * @param {Array} data.events - events-data.mjs
 * @param {Array} data.entities - political-entities-data.mjs
 * @param {Array} data.administrations - administrations-data.mjs
 * @param {string[]} data.provisionTypeCodes - codes in gov_provision_types
 * @param {string} today - ISO date 'YYYY-MM-DD'
 * @returns {string[]} problems found, empty when the data is sound
 */
export function checkSeedIntegrity(data, today) {
  return [
    ...checkProvisionTypes(data.provisions, data.provisionTypeCodes),
    ...checkProvisionStatuses(data.provisions, today),
    ...checkProvisionParents(data.provisions),
    ...checkInitiatives(data),
    ...checkChanges(data),
  ]
}

/** Throws with every problem listed, so seeding stops before writing anything. */
export function assertSeedIntegrity(data, today) {
  const problems = checkSeedIntegrity(data, today)
  if (problems.length > 0) {
    throw new Error(`Seed data is inconsistent:\n${problems.map((p) => `  - ${p}`).join('\n')}`)
  }
}

export function checkProvisionTypes(provisions, provisionTypeCodes) {
  const known = new Set(provisionTypeCodes)
  const problems = []
  for (const provision of provisions) {
    for (const code of provision.types ?? []) {
      if (!known.has(code)) {
        problems.push(`Provision "${provision.title}": unknown provision type "${code}"`)
      }
    }
  }
  return problems
}

// The status has to agree with the period citizens live with the provision.
export function checkProvisionStatuses(provisions, today) {
  const problems = []
  for (const { title, status, startsOn, endsOn } of provisions) {
    const notStarted = Boolean(startsOn) && startsOn > today
    const over = Boolean(endsOn) && endsOn < today

    if (status === 'planned' && startsOn && !notStarted) {
      problems.push(`Provision "${title}": status is planned but it started on ${startsOn}`)
    } else if (status === 'ended' && !over) {
      problems.push(
        `Provision "${title}": status is ended but ${endsOn ? `it ends on ${endsOn}` : 'it has no end date'}`
      )
    } else if (status === 'active' || status === 'suspended') {
      if (notStarted) {
        problems.push(`Provision "${title}": status is ${status} but it starts on ${startsOn}`)
      }
      if (over) {
        problems.push(`Provision "${title}": status is ${status} but it ended on ${endsOn}`)
      }
    }
  }
  return problems
}

// A parent is a provision of the same entity, and the tree has no cycles.
export function checkProvisionParents(provisions) {
  const byTitle = new Map(provisions.map((p) => [p.title, p]))
  const problems = []
  for (const provision of provisions) {
    if (!provision.parent) continue
    const parent = byTitle.get(provision.parent)
    if (!parent) {
      problems.push(`Provision "${provision.title}": parent "${provision.parent}" does not exist`)
      continue
    }
    if (parent.entity !== provision.entity) {
      problems.push(
        `Provision "${provision.title}": parent "${parent.title}" belongs to another entity (${parent.entity})`
      )
    }
    // Walk up the tree; meeting the starting provision again means a cycle.
    const seen = new Set([provision.title])
    let current = parent
    while (current) {
      if (seen.has(current.title)) {
        problems.push(`Provision "${provision.title}": its parents form a cycle`)
        break
      }
      seen.add(current.title)
      current = current.parent ? byTitle.get(current.parent) : null
    }
  }
  return problems
}

export function checkInitiatives({ initiatives, provisions, entities, administrations }) {
  const entityNames = new Set(entities.map((e) => e.name))
  const administrationsByName = new Map(administrations.map((a) => [a.name, a]))
  const provisionTitles = new Set(provisions.map((p) => p.title))
  const problems = []
  const titles = new Set()

  for (const initiative of initiatives) {
    const label = `Initiative "${initiative.title}"`

    if (titles.has(initiative.title)) problems.push(`${label}: duplicate title`)
    titles.add(initiative.title)

    if (!entityNames.has(initiative.entity)) {
      problems.push(`${label}: entity "${initiative.entity}" does not exist`)
    }

    if (initiative.administration) {
      const administration = administrationsByName.get(initiative.administration)
      if (!administration) {
        problems.push(`${label}: administration "${initiative.administration}" does not exist`)
      } else if (administration.entity !== initiative.entity) {
        problems.push(
          `${label}: administration "${administration.name}" belongs to another entity (${administration.entity})`
        )
      }
    }

    // ended_on is the day it was delivered or dropped, so it goes with those
    // two statuses and no other.
    const closed = initiative.status === 'delivered' || initiative.status === 'dropped'
    if (closed && !initiative.endedOn) {
      problems.push(`${label}: status is ${initiative.status} but it has no endedOn`)
    }
    if (!closed && initiative.endedOn) {
      problems.push(`${label}: status is ${initiative.status} but it has endedOn ${initiative.endedOn}`)
    }

    for (const target of initiative.provisions ?? []) {
      if (!provisionTitles.has(target.title)) {
        problems.push(`${label}: targets provision "${target.title}", which does not exist`)
      }
    }
  }
  return problems
}

// As gov_changes allows (app/src/lib/domain/government.ts).
const CHANGE_KINDS = ['step', 'postponed', 'cost', 'status', 'parameter', 'other']

export function checkChanges({ changes, events, provisions, initiatives, entities, administrations }) {
  const names = {
    provision: new Set(provisions.map((p) => p.title)),
    initiative: new Set(initiatives.map((i) => i.title)),
    entity: new Set(entities.map((e) => e.name)),
    administration: new Set(administrations.map((a) => a.name)),
  }
  const eventTitles = new Set(events.map((e) => e.title))
  const problems = []

  for (const change of changes) {
    const label = `Change "${change.description ?? `${change.field} of ${change.targetName}`}"`
    const targets = names[change.targetType]
    if (!targets) {
      problems.push(`${label}: unknown target type "${change.targetType}"`)
    } else if (!targets.has(change.targetName)) {
      problems.push(`${label}: ${change.targetType} "${change.targetName}" does not exist`)
    }
    if (change.initiative && !names.initiative.has(change.initiative)) {
      problems.push(`${label}: initiative "${change.initiative}" does not exist`)
    }
    if (!CHANGE_KINDS.includes(change.kind)) problems.push(`${label}: unknown kind "${change.kind}"`)
    if (change.event && !eventTitles.has(change.event)) {
      problems.push(`${label}: event "${change.event}" does not exist`)
    }
  }
  return problems
}
