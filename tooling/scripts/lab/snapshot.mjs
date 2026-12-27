#!/usr/bin/env node
/**
 * `pnpm lab:snapshot`: write an Entity's data as JSON into app/src/fixtures,
 * for Storybook stories (lab variants and component stories) to draw from. `--help` prints the text below.
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { resolveTarget, describeTarget, connect } from '../db/target.mjs'
import { one, all } from '../db/sql.mjs'

const FIXTURES = fileURLToPath(new URL('../../../app/src/fixtures', import.meta.url))

export const HELP = `pnpm lab:snapshot [options]

Write one Entity's data to <out>/<entity slug>.json, shaped like the domain:
the Entity, the whole Category tree, its Provisions and Initiatives with
their Figures and Artifacts, its coverage by root Category, Administrations, Changes and Events. Records point at each other by stable
keys (Category key, Provision and Initiative slug, Administration name, Event
key), never by database id, and everything is sorted, so two runs on the same
data write the same bytes. Only reads: never writes to the database.

Options

  --entity <slug>  The Entity. Default: comune-di-milano.
  --out <dir>      Where to write. Default: app/src/fixtures.
  --prod           Read production, from .env.prod, in a read-only
                   transaction. Default: the local database.
  --help           Print this.
`

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: {
    entity: { type: 'string', default: 'comune-di-milano' },
    out: { type: 'string', default: FIXTURES },
    prod: { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
})

if (values.help) {
  console.log(HELP)
} else {
  const target = resolveTarget({ prod: values.prod })
  console.error(describeTarget(target))
  const db = await connect(target)
  try {
    // Read-only: Postgres refuses any write inside this transaction.
    await db.query('BEGIN TRANSACTION READ ONLY')
    const snapshot = await readSnapshot(db, values.entity)
    await db.query('ROLLBACK')
    mkdirSync(values.out, { recursive: true })
    const file = join(values.out, `${values.entity}.json`)
    writeFileSync(file, JSON.stringify(snapshot, null, 2) + '\n')
    console.error(`Wrote ${file}`)
  } finally {
    await db.end()
  }
}

async function readSnapshot(db, slug) {
  const entity = await one(
    db,
    `SELECT id, slug, name, native_name AS "nativeName", type, language, population, description
     FROM gov_entities WHERE slug = $1`,
    [slug]
  )
  if (!entity) throw new Error(`No Entity with slug ${slug}`)
  const { id, ...rest } = entity
  return {
    entity: rest,
    // The whole tree, the same for every Entity, depth first in the tree's order.
    categories: await all(
      db,
      `WITH RECURSIVE tree AS (
         SELECT id, key, NULL::text AS parent, title, description, ARRAY[order_index, 0] AS sort, ARRAY[key] AS keys
         FROM tax_categories WHERE parent_id IS NULL
         UNION ALL
         SELECT c.id, c.key, tree.key, c.title, c.description, tree.sort || ARRAY[c.order_index, 0], tree.keys || c.key
         FROM tax_categories c JOIN tree ON c.parent_id = tree.id
       )
       SELECT key, parent, title, description FROM tree ORDER BY sort, keys`
    ),
    // One row per root Category swept or described; none for one never looked at.
    coverage: await all(
      db,
      `SELECT c.key AS category, v.swept_on::text AS "sweptOn", v.described_on::text AS "describedOn"
       FROM gov_coverage v JOIN tax_categories c ON c.id = v.category_id WHERE v.entity_id = $1 ORDER BY c.key`,
      [id]
    ),
    provisionTypes: await all(db, `SELECT code, label, description FROM gov_provision_types ORDER BY code`),
    provisions: unique(
      'Provision slug',
      await all(
        db,
        `SELECT p.slug, p.title, p.other_names AS "otherNames", p.checked_on::text AS "checkedOn", p.tagline, p.description, c.key AS category, parent.slug AS parent,
                p.status, p.starts_on::text AS "startsOn", p.ends_on::text AS "endsOn", p.relevance, p.icon,
                COALESCE((SELECT array_agg(t.code ORDER BY t.code) FROM gov_provision_type_assocs a
                          JOIN gov_provision_types t ON t.id = a.type_id WHERE a.provision_id = p.id), '{}') AS types,
                COALESCE((SELECT json_agg(json_build_object('label', f.label, 'value', f.value, 'unit', f.unit,
                            'standing', f.standing, 'day', f.day) ORDER BY f.position, f.label, f.standing, f.day)
                          FROM gov_figures f WHERE f.provision_id = p.id), '[]') AS figures,
                COALESCE((SELECT json_agg(json_build_object('title', a.title, 'description', a.description, 'type', a.type,
                            'content', a.content, 'asOf', a.as_of, 'note', a.note) ORDER BY a.title)
                          FROM kno_artifacts a JOIN gov_record_artifacts l ON l.artifact_id = a.id WHERE l.provision_id = p.id), '[]') AS artifacts
         FROM gov_provisions p
         LEFT JOIN tax_categories c ON c.id = p.category_id
         LEFT JOIN gov_provisions parent ON parent.id = p.parent_id
         WHERE p.entity_id = $1 ORDER BY p.slug, p.id`,
        [id]
      )
    ),
    administrations: unique(
      'Administration name',
      await all(
        db,
        `SELECT name, status, term_start::date::text AS "termStart", term_end::date::text AS "termEnd", description
         FROM gov_administrations WHERE entity_id = $1 ORDER BY term_start, name`,
        [id]
      ),
      (a) => a.name
    ),
    // targets: the Provisions each one creates, changes or ends. A Provision of
    // another Entity carries that Entity's slug and is not in this file.
    initiatives: unique(
      'Initiative slug',
      await all(
        db,
        `SELECT i.slug, i.title, i.other_names AS "otherNames", i.checked_on::text AS "checkedOn", i.tagline, i.description, i.status, i.relevance, c.key AS category,
                a.name AS administration, i.first_named_on::text AS "firstNamedOn",
                i.started_on::text AS "startedOn", i.target_on::text AS "targetOn", i.ended_on::text AS "endedOn",
                i.planned_cost::float8 AS "plannedCost", i.actual_cost::float8 AS "actualCost", i.currency,
                COALESCE((SELECT json_agg(json_strip_nulls(json_build_object(
                            'provision', p.slug, 'effect', ip.effect,
                            'entity', CASE WHEN p.entity_id <> i.entity_id THEN pe.slug END
                          )) ORDER BY pe.slug, p.slug)
                          FROM gov_initiative_provisions ip
                          JOIN gov_provisions p ON p.id = ip.provision_id
                          JOIN gov_entities pe ON pe.id = p.entity_id
                          WHERE ip.initiative_id = i.id), '[]') AS targets,
                COALESCE((SELECT json_agg(json_build_object('label', f.label, 'value', f.value, 'unit', f.unit,
                            'standing', f.standing, 'day', f.day) ORDER BY f.position, f.label, f.standing, f.day)
                          FROM gov_figures f WHERE f.initiative_id = i.id), '[]') AS figures,
                COALESCE((SELECT json_agg(json_build_object('title', a.title, 'description', a.description, 'type', a.type,
                            'content', a.content, 'asOf', a.as_of, 'note', a.note) ORDER BY a.title)
                          FROM kno_artifacts a JOIN gov_record_artifacts l ON l.artifact_id = a.id WHERE l.initiative_id = i.id), '[]') AS artifacts
         FROM gov_initiatives i
         LEFT JOIN tax_categories c ON c.id = i.category_id
         LEFT JOIN gov_administrations a ON a.id = i.administration_id
         WHERE i.entity_id = $1 ORDER BY i.slug`,
        [id]
      )
    ),
    ...(await readHistory(db, id)),
  }
}

/**
 * The Changes to the Entity and its records, each target named by its key
 * (the slug, or the name of an Administration), and the Events they cite.
 * An Event has no key of its own in the database: it is its date and title.
 */
async function readHistory(db, entityId) {
  const changes = await all(
    db,
    `WITH targets AS (
       SELECT 'entity' AS type, id, slug AS key FROM gov_entities WHERE id = $1
       UNION ALL SELECT 'provision', id, slug FROM gov_provisions WHERE entity_id = $1
       UNION ALL SELECT 'initiative', id, slug FROM gov_initiatives WHERE entity_id = $1
       UNION ALL SELECT 'administration', id, name FROM gov_administrations WHERE entity_id = $1
     )
     SELECT json_build_object('type', t.type, 'key', t.key) AS target, i.slug AS initiative,
            e.date::text AS "eventDate", e.title AS "eventTitle",
            c.kind, c.field, c.old_value AS "oldValue", c.new_value AS "newValue", c.type, c.date::text AS date, c.seen, c.description
     FROM gov_changes c
     JOIN targets t ON t.type = c.target_type AND t.id = c.target_id
     LEFT JOIN gov_initiatives i ON i.id = c.initiative_id
     LEFT JOIN eve_events e ON e.id = c.event_id
     ORDER BY c.date, t.type, t.key, c.kind, c.description, e.date, e.title`,
    [entityId]
  )
  const events = await all(
    db,
    `SELECT DISTINCT e.date::text AS date, e.title, e.type, e.description_short AS "descriptionShort", e.description
     FROM eve_events e
     WHERE e.id IN (SELECT event_id FROM gov_changes WHERE event_id IS NOT NULL)
     ORDER BY date, title`
  )
  const cited = new Set(changes.filter((c) => c.eventDate).map((c) => eventKey(c.eventDate, c.eventTitle)))
  return {
    changes: changes.map(({ eventDate, eventTitle, ...change }) => ({
      ...change,
      event: eventDate ? eventKey(eventDate, eventTitle) : null,
    })),
    events: unique(
      'Event key',
      events.map((e) => ({ key: eventKey(e.date, e.title), ...e })).filter((e) => cited.has(e.key)),
      (e) => e.key
    ),
  }
}

/** "2025-01-15-approvazione-bilancio-previsionale-2025" */
function eventKey(date, title) {
  return `${date}-${title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`
}

/** The records, after checking that no two share the key they are pointed at by. */
function unique(what, records, key = (r) => r.slug) {
  const seen = new Set()
  for (const record of records) {
    if (seen.has(key(record))) throw new Error(`Two records with ${what} ${key(record)}`)
    seen.add(key(record))
  }
  return records
}
