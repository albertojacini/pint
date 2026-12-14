/**
 * The research pipeline's working memory and its one write path.
 *
 * Every function takes a connected pg client first (see target.mjs) and plain
 * JSON-able data after it. Records go in and come out with the column names of
 * the gov_pipeline_* tables (app/src/lib/db/schema/gov-pipeline.ts), so what a
 * function returns can be fed back to another. The CLI in cli.mjs is a thin
 * shell over these functions.
 *
 * The flow:
 *   startRun            a Run: one session's piece of work
 *   recordCandidates    the things judged to be one thing, with a Verdict
 *   recordMentions      where a Candidate was seen (append-only)
 *   findCandidates      match a wording against what is already decided
 *   proposeEdits        one operation on one product row, validated, pending
 *   listPendingEdits    for review, least confident first
 *   decideEdits         approve or reject
 *   applyEdits          write approved Edits to the product table, in the
 *                       order they were proposed
 *
 * For enrichment, which describes Provisions and Initiatives already accepted:
 *   findProvisions      accepted Provisions, what each lacks, their Mentions
 *   findInitiatives     the same for Initiatives
 *   findCategories      the Category tree, to choose from
 *   findAdministrations an Entity's Administrations, and the one in office on a day
 *
 * applyEdits is the only code that writes researched data to the product
 * tables (TARGETS below).
 * Vocabulary: GLOSSARY.md, "Pipeline".
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// The identity a Candidate gives the row created from it.
const fromCandidate = (c) => ({
  entity_id: c.entity_id,
  title: c.title,
  slug: c.key,
  tagline: c.tagline ?? undefined,
  status: c.status ?? undefined,
})

// Throws when the Entity already has a row of `table` with this slug.
const slugFree = (table) => async (db, { entity_id, slug }) => {
  const taken = await one(db, `SELECT 1 FROM ${table} WHERE entity_id = $1 AND slug = $2`, [entity_id, slug])
  if (taken) throw new Error(`The Entity already has a row with slug "${slug}" in ${table}`)
}

/**
 * The product tables an Edit can write: Provisions, Initiatives, and the
 * Provisions an Initiative targets (one row per Initiative and Provision).
 * - candidateKind / candidateLink: which Candidates describe rows of this
 *   table, and the Candidate column that points at the row. A table without
 *   them has no Candidates: its create Edits give the whole row, with sources.
 * - readOnly: columns no Edit may set.
 * - label: the columns that tell a reviewer which row an Edit is about.
 * - fromCandidate: the payload of a create Edit made from a Candidate.
 * - beforeCreate: a rule a new row must meet that the table does not enforce.
 * - parent: the column holding the row a row sits under, set from the
 *   Candidates' parent_key.
 * - check: a rule on a payload that the table does not enforce; `row` is the
 *   row written, or undefined for a create. Throws.
 * - polymorphic: references to a row that are not foreign keys, as
 *   [table, type column, id column, type value]. A merge re-points them.
 */
export const TARGETS = {
  gov_provisions: {
    candidateKind: 'provision',
    candidateLink: 'provision_id',
    readOnly: ['id', 'created_at', 'updated_at'],
    label: ['id', 'title', 'slug'],
    fromCandidate,
    beforeCreate: slugFree('gov_provisions'),
    parent: 'parent_id',
    polymorphic: [
      ['gov_changes', 'target_type', 'target_id', 'provision'],
      ['tax_taggables', 'taggable_type', 'taggable_id', 'provision'],
      ['disc_posts', 'target_type', 'target_id', 'provision'],
    ],
  },
  gov_initiatives: {
    candidateKind: 'initiative',
    candidateLink: 'initiative_id',
    readOnly: ['id', 'created_at', 'updated_at'],
    label: ['id', 'title', 'slug'],
    fromCandidate,
    beforeCreate: slugFree('gov_initiatives'),
    // The two costs are in one currency, and mean nothing without it.
    check: (payload, row) => {
      const cost = ['planned_cost', 'actual_cost'].some((field) => payload[field] != null)
      if (cost && !(payload.currency ?? row?.currency)) {
        throw new Error('A cost needs its currency (ISO 4217, e.g. "EUR"): in the payload, or already on the row')
      }
    },
    polymorphic: [['gov_changes', 'target_type', 'target_id', 'initiative']],
  },
  gov_initiative_provisions: {
    readOnly: ['id', 'created_at'],
    label: ['id', 'initiative_id', 'provision_id', 'effect'],
    polymorphic: [],
  },
}

// kind of Candidate -> the product table its rows are in.
const TABLE_OF_KIND = Object.fromEntries(
  Object.entries(TARGETS)
    .filter(([, target]) => target.candidateKind)
    .map(([table, target]) => [target.candidateKind, table])
)

// ============================================================================
// Small SQL helpers
// ============================================================================

// How many transactions deep each connection is. Inside one, a transaction is
// a savepoint, so the functions below can call each other and a caller can
// wrap several of them into one all-or-nothing piece of work.
const depths = new WeakMap()

async function transaction(db, fn, { keep }) {
  const depth = depths.get(db) ?? 0
  const savepoint = `gov_pipeline_${depth}`
  const [begin, commit, rollback] = depth
    ? [
        `SAVEPOINT ${savepoint}`,
        `RELEASE SAVEPOINT ${savepoint}`,
        `ROLLBACK TO SAVEPOINT ${savepoint}; RELEASE SAVEPOINT ${savepoint}`,
      ]
    : ['BEGIN', 'COMMIT', 'ROLLBACK']
  await db.query(begin)
  depths.set(db, depth + 1)
  let done = false
  try {
    const result = await fn()
    if (keep) {
      await db.query(commit)
      done = true
    }
    return result
  } finally {
    depths.set(db, depth)
    if (!done) await db.query(rollback)
  }
}

/**
 * Run `fn` as one piece of work on the connection: all of what it writes is
 * kept, or, if it throws, none of it. Every function here that writes does so
 * through this, and they nest: wrap several calls to make them one.
 * @returns what `fn` returns.
 */
export const inTransaction = (db, fn) => transaction(db, fn, { keep: true })

/**
 * Run `fn` and undo everything it wrote, whether it throws or not: what would
 * happen, without it happening.
 * @returns what `fn` returns.
 */
export const dryRun = (db, fn) => transaction(db, fn, { keep: false })

const one = async (db, text, values) => (await db.query(text, values)).rows[0]
const all = async (db, text, values) => (await db.query(text, values)).rows
const quoted = (columns) => columns.map((c) => `"${c}"`).join(', ')

async function insert(db, table, record) {
  const columns = Object.keys(record)
  return one(
    db,
    `INSERT INTO ${table} (${quoted(columns)})
     VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
    Object.values(record)
  )
}

async function update(db, table, id, record) {
  const columns = Object.keys(record)
  const row = await one(
    db,
    `UPDATE ${table} SET ${columns.map((c, i) => `"${c}" = $${i + 2}`).join(', ')}
     WHERE id = $1 RETURNING *`,
    [id, ...Object.values(record)]
  )
  if (!row) throw new Error(`No row ${id} in ${table}`)
  return row
}

async function existing(db, table, id) {
  const row = await one(db, `SELECT * FROM ${table} WHERE id = $1`, [id])
  if (!row) throw new Error(`No row ${id} in ${table}`)
  return row
}

const defined = (record) => Object.fromEntries(Object.entries(record).filter(([, v]) => v !== undefined))

// ============================================================================
// Runs
// ============================================================================

/**
 * An Entity by id, slug or name.
 * @returns {Promise<{ id: string, name: string, slug: string }>}
 */
export async function findEntity(db, ref) {
  const entity = await one(
    db,
    `SELECT id, name, slug FROM gov_entities WHERE ${UUID.test(ref) ? 'id = $1::uuid' : 'slug = $1 OR name = $1'}`,
    [ref]
  )
  if (!entity) throw new Error(`No Entity "${ref}"`)
  return entity
}

const entityId = async (db, ref) => (await findEntity(db, ref)).id

/**
 * Start a Run.
 * @param {{ entity: string, request: 'sweep'|'vet'|'review'|'enrich'|'migration', scope?: string, runBy: string }} options
 *   entity: id, slug or name. scope: the rest of the request in free text.
 * @returns the gov_pipeline_runs row; its `id` goes to the other functions as runId.
 */
export async function startRun(db, { entity, request, scope, runBy }) {
  return insert(
    db,
    'gov_pipeline_runs',
    defined({ entity_id: await entityId(db, entity), request, scope, run_by: runBy })
  )
}

// ============================================================================
// Candidates and Mentions
// ============================================================================

const CANDIDATE_FIELDS = ['title', 'names', 'verdict', 'reason', 'tagline', 'status', 'parent_key', 'external_ids', 'notes', 'provision_id', 'initiative_id']
/** The Verdicts that say a Candidate is a thing of its kind. */
export const ACCEPTED_VERDICTS = ['new', 'same-as-existing']
/**
 * The statuses a Provision can have. The scripts' copy of PROVISION_STATUSES
 * in app/src/lib/domain/government.ts, which a .mjs script cannot import.
 */
export const PROVISION_STATUSES = ['planned', 'active', 'suspended', 'ended']
/** The statuses an Initiative can have: the scripts' copy of INITIATIVE_STATUSES there. */
export const INITIATIVE_STATUSES = ['planned', 'in_progress', 'delivered', 'dropped']
/** The Verdict that says a Candidate is not a thing of its kind, by kind. */
export const NOT_ONE = { provision: 'not-a-provision', initiative: 'not-an-initiative' }

// The Candidate of an Entity with this kind and key, or undefined.
const candidateByKey = (db, entity_id, kind, key) =>
  one(db, `SELECT * FROM gov_pipeline_candidates WHERE entity_id = $1 AND kind = $2 AND key = $3`, [
    entity_id,
    kind,
    key,
  ])

// Stores a Mention unless the Candidate already has this wording at this URL.
// Returns the new row, or undefined.
const insertMention = (db, runId, candidateId, { wording, url, seen_on = new Date(), context }) =>
  one(
    db,
    `INSERT INTO gov_pipeline_mentions (candidate_id, wording, url, seen_on, context, run_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (candidate_id, url, wording) DO NOTHING RETURNING *`,
    [candidateId, wording, url, seen_on, context, runId]
  )

/**
 * Record Candidates of the Run's Entity: create the ones whose key is new,
 * update the others. A field left out keeps its stored value; the key never
 * changes.
 *
 * @param {{ runId: string, candidates: Array<{
 *   kind?: 'provision'|'initiative',   // default 'provision'
 *   key: string, title?: string, names?: string[],
 *   verdict?: 'new'|'same-as-existing'|'not-a-provision'|'not-an-initiative'|'other-entity'|'unresolved',
 *   reason?: string, tagline?: string, status?: string,
 *   parent_key?: string,               // key of the Candidate it sits under (Provisions only)
 *   external_ids?: Record<string, string>, notes?: string,
 *   provision_id?: string, initiative_id?: string, // the product row, by kind
 *   mentions?: Array<{ wording: string, url: string, seen_on?: string, context?: string }>,
 * }> }} options  title and verdict are required for a new key. not-a-provision
 *   is a Verdict on a provision Candidate only, not-an-initiative on an
 *   initiative Candidate only.
 * @returns the gov_pipeline_candidates rows, in the order given.
 */
export async function recordCandidates(db, { runId, candidates }) {
  const run = await existing(db, 'gov_pipeline_runs', runId)
  return inTransaction(db, async () => {
    const rows = []
    for (const { kind = 'provision', key, mentions = [], ...rest } of candidates) {
      const fields = defined(Object.fromEntries(CANDIDATE_FIELDS.map((f) => [f, rest[f]])))
      if (Object.values(NOT_ONE).includes(fields.verdict) && fields.verdict !== NOT_ONE[kind]) {
        throw new Error(`"${key}" is a ${kind} Candidate: its Verdict cannot be ${fields.verdict} (use ${NOT_ONE[kind]})`)
      }
      if (fields.external_ids) fields.external_ids = JSON.stringify(fields.external_ids)
      const known = await candidateByKey(db, run.entity_id, kind, key)
      const row = known
        ? await update(db, 'gov_pipeline_candidates', known.id, fields)
        : await insert(db, 'gov_pipeline_candidates', { entity_id: run.entity_id, kind, key, ...fields })
      for (const mention of mentions) await insertMention(db, runId, row.id, mention)
      rows.push(row)
    }
    return rows
  })
}

/**
 * Append Mentions to Candidates of the Run's Entity. A Mention already stored
 * (same Candidate, URL and wording) is skipped.
 *
 * @param {{ runId: string, mentions: Array<{
 *   key: string,                       // the Candidate's key
 *   kind?: 'provision'|'initiative',   // default 'provision'
 *   wording: string, url: string,
 *   seen_on?: string,                  // YYYY-MM-DD, today if left out
 *   context?: string,                  // at most one sentence
 * }> }} options
 * @returns the gov_pipeline_mentions rows that were new.
 */
export async function recordMentions(db, { runId, mentions }) {
  const run = await existing(db, 'gov_pipeline_runs', runId)
  return inTransaction(db, async () => {
    const rows = []
    for (const { key, kind = 'provision', ...mention } of mentions) {
      const candidate = await candidateByKey(db, run.entity_id, kind, key)
      if (!candidate) throw new Error(`No ${kind} Candidate "${key}" for this Entity`)
      const row = await insertMention(db, runId, candidate.id, mention)
      if (row) rows.push(row)
    }
    return rows
  })
}

/**
 * Candidates of an Entity, to match a new Mention against. Rejected ones are
 * included: a thing already judged is recognised, whatever the Verdict.
 *
 * @param {{
 *   entity: string,                    // id, slug or name
 *   kind?: 'provision'|'initiative',
 *   key?: string,
 *   text?: string,                     // a title or one of the names, case ignored
 *   externalId?: { scheme: string, value: string },
 * }} options  key, text and externalId are alternatives: a Candidate matching
 *   any of them is returned. With none of them, all Candidates of the Entity.
 * @returns gov_pipeline_candidates rows by title, each with `mentions`: its
 *   gov_pipeline_mentions rows.
 */
export async function findCandidates(db, { entity, kind, key, text, externalId }) {
  const values = [await entityId(db, entity)]
  const $ = (value) => `$${values.push(value)}`

  const where = ['c.entity_id = $1']
  if (kind) where.push(`c.kind = ${$(kind)}`)
  const matches = []
  if (key) matches.push(`c.key = ${$(key)}`)
  if (text) {
    const p = $(text.trim())
    matches.push(`lower(c.title) = lower(${p})`)
    matches.push(`EXISTS (SELECT 1 FROM unnest(c.names) AS name WHERE lower(name) = lower(${p}))`)
  }
  if (externalId) matches.push(`c.external_ids ->> ${$(externalId.scheme)} = ${$(externalId.value)}`)
  if (matches.length) where.push(`(${matches.join(' OR ')})`)

  return all(
    db,
    `SELECT c.*, (
       SELECT coalesce(json_agg(m ORDER BY m.seen_on, m.wording), '[]'::json)
       FROM gov_pipeline_mentions m WHERE m.candidate_id = c.id
     ) AS mentions
     FROM gov_pipeline_candidates c
     WHERE ${where.join(' AND ')}
     ORDER BY c.title, c.key`,
    values
  )
}

// ============================================================================
// Edits
// ============================================================================

// column name -> data type, for a product table.
async function columnsOf(db, table) {
  const rows = await all(
    db,
    `SELECT column_name, data_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1`,
    [table]
  )
  return Object.fromEntries(rows.map((r) => [r.column_name, r.data_type]))
}

export const TO_VERIFY = 'TO VERIFY'

// Check the sources of a proposed Edit against what it writes. Throws on a
// payload field without a source, a source for a field not written, anything
// that is not a list of web addresses or TO_VERIFY, and a confidence above 0.5
// when a field is TO_VERIFY.
function checkSources(payload, sources, confidence) {
  for (const field of Object.keys(sources)) {
    if (!(field in payload)) throw new Error(`sources names "${field}", which the payload does not write`)
  }
  for (const field of Object.keys(payload)) {
    const source = sources[field]
    if (source === undefined) {
      throw new Error(`No source for "${field}": give the URLs it was read at, or "${TO_VERIFY}"`)
    }
    if (source === TO_VERIFY) {
      if (confidence > 0.5) throw new Error(`"${field}" is ${TO_VERIFY}: the Edit's confidence can be 0.5 at most`)
      continue
    }
    if (!Array.isArray(source) || !source.length || !source.every((url) => /^https?:\/\/\S+$/.test(url))) {
      throw new Error(`The source of "${field}" is a list of URLs or "${TO_VERIFY}"`)
    }
  }
}

// Check a proposed Edit and return the gov_pipeline_edits record to store.
// Throws on anything that could not be applied as asked.
async function checked(db, runId, proposed) {
  const { operation, target_id, merge_source_id, candidate_id, class: editClass, confidence } = proposed
  const candidate = candidate_id && (await existing(db, 'gov_pipeline_candidates', candidate_id))
  const target_table = proposed.target_table ?? (candidate ? TABLE_OF_KIND[candidate.kind] : 'gov_provisions')
  const target = TARGETS[target_table]
  if (!target) {
    throw new Error(`${target_table} is not a table Edits can write (only: ${Object.keys(TARGETS).join(', ')})`)
  }

  let payload = proposed.payload ?? {}
  let row
  if (operation === 'create') {
    if (target_id) throw new Error('A create Edit has no target_id: the row does not exist yet')
    if (candidate) {
      if (candidate.kind !== target.candidateKind) {
        throw new Error(`Candidate "${candidate.key}" is of kind ${candidate.kind}: it cannot become a row of ${target_table}`)
      }
      if (!ACCEPTED_VERDICTS.includes(candidate.verdict) || candidate[target.candidateLink]) {
        throw new Error(
          `Candidate "${candidate.key}" cannot be created: its verdict is ${candidate.verdict}` +
            (candidate[target.candidateLink] ? ' and it already has a row' : '')
        )
      }
      const waiting = await one(
        db,
        `SELECT state FROM gov_pipeline_edits
         WHERE candidate_id = $1 AND operation = 'create' AND state IN ('pending', 'approved')`,
        [candidate_id]
      )
      if (waiting) throw new Error(`Candidate "${candidate.key}" already has a create Edit ${waiting.state}`)
      payload = { ...defined(target.fromCandidate(candidate)), ...payload }
    }
  } else {
    if (!target_id) throw new Error(`${operation} needs target_id`)
    row = await existing(db, target_table, target_id)
  }
  const left_empty = proposed.left_empty ?? {}
  if (Object.keys(left_empty).length) {
    if (operation !== 'update') throw new Error('Only an update Edit leaves fields empty')
    const enriched = ENRICHED[target_table] ?? {}
    for (const [field, reason] of Object.entries(left_empty)) {
      if (!enriched[field]) {
        throw new Error(`"${field}" cannot be left empty: it is not a field enrichment sets (${Object.keys(enriched).join(', ')})`)
      }
      if (field in payload) throw new Error(`"${field}" is both written and left empty`)
      if (!(await isEmpty(db, target_table, row, field))) {
        throw new Error(`"${field}" is not empty on ${target_id}: it cannot be left empty`)
      }
      if (typeof reason !== 'string' || !reason.trim()) throw new Error(`"${field}" is left empty without a reason`)
    }
  }
  if (operation === 'update' && !Object.keys(payload).length && !Object.keys(left_empty).length) {
    throw new Error('An update Edit with an empty payload writes nothing')
  }
  if (operation === 'status' && Object.keys(payload).join() !== 'status') {
    throw new Error('A status Edit writes only "status"')
  }
  // An update writes facts that nothing else vouches for, so it always says
  // where they were read; so does anything written to a table that has no
  // Candidates. A create from a Candidate has the Candidate's Mentions.
  const sources = proposed.sources ?? {}
  if (operation === 'update' || !target.candidateKind || Object.keys(sources).length) {
    checkSources(payload, sources, confidence)
  }
  if (operation === 'merge') {
    if (!merge_source_id) throw new Error('merge needs merge_source_id')
    if (merge_source_id === target_id) throw new Error('A row cannot be merged into itself')
    await existing(db, target_table, merge_source_id)
  }

  const columns = await columnsOf(db, target_table)
  for (const column of Object.keys(payload)) {
    if (!(column in columns) || target.readOnly.includes(column)) {
      throw new Error(`Unknown column "${column}" on ${target_table}`)
    }
  }
  target.check?.(payload, row)

  return defined({
    run_id: runId,
    operation,
    target_table,
    target_id,
    merge_source_id: operation === 'merge' ? merge_source_id : undefined,
    candidate_id,
    payload,
    sources,
    left_empty,
    class: editClass,
    confidence,
  })
}

// Point everything that refers to row `from` of `table` at row `to`. A
// reference `to` already has (the same Tag, the same Provision Type) is dropped.
async function repoint(db, table, from, to) {
  const references = await all(
    db,
    `SELECT cl.relname AS table, att.attname AS column
     FROM pg_constraint con
     JOIN pg_class cl ON cl.oid = con.conrelid
     JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = con.conkey[1]
     WHERE con.contype = 'f' AND con.confrelid = $1::regclass`,
    [table]
  )
  const places = [
    ...references.map((r) => [r.table, r.column, '']),
    ...TARGETS[table].polymorphic.map(([t, typeColumn, idColumn, type]) => [
      t,
      idColumn,
      ` AND "${typeColumn}" = '${type}'`,
    ]),
  ]
  for (const [place, column, andType] of places) {
    const rows = await all(db, `SELECT id FROM ${place} WHERE "${column}" = $1${andType}`, [from])
    for (const { id } of rows) {
      await db.query('SAVEPOINT repoint')
      try {
        await db.query(`UPDATE ${place} SET "${column}" = $2 WHERE id = $1`, [id, to])
        await db.query('RELEASE SAVEPOINT repoint')
      } catch (error) {
        if (error.code !== '23505') throw error // not a duplicate
        await db.query('ROLLBACK TO SAVEPOINT repoint')
        await db.query(`DELETE FROM ${place} WHERE id = $1`, [id])
      }
    }
    // A row that pointed at the one merged into it would now point at itself.
    if (place === table) await db.query(`UPDATE ${table} SET "${column}" = NULL WHERE id = $1 AND "${column}" = $1`, [to])
  }
}

// A Candidate's parent_key, carried to the product rows once the Candidate has
// its row: the row goes under its parent's row, and the rows of its children
// go under it. Whichever of parent and child is created last makes the link.
// Nothing to do on a table whose rows have no parent.
async function linkParents(db, table, candidateId) {
  const { parent, candidateLink: link } = TARGETS[table]
  if (!parent) return
  const sameSet = `p.entity_id = c.entity_id AND p.kind = c.kind`
  await db.query(
    `UPDATE ${table} SET ${parent} = p.${link}
     FROM gov_pipeline_candidates c
     JOIN gov_pipeline_candidates p ON ${sameSet} AND p.key = c.parent_key
     WHERE c.id = $1 AND ${table}.id = c.${link} AND p.${link} IS NOT NULL`,
    [candidateId]
  )
  await db.query(
    `UPDATE ${table} SET ${parent} = p.${link}
     FROM gov_pipeline_candidates p
     JOIN gov_pipeline_candidates c ON ${sameSet} AND c.parent_key = p.key
     WHERE p.id = $1 AND ${table}.id = c.${link}`,
    [candidateId]
  )
}

// Carry out an Edit on its product table, inside the caller's transaction.
// Returns the id of the row written.
async function write(db, { operation, target_table, target_id, merge_source_id, payload }) {
  const columns = await columnsOf(db, target_table)
  const values = Object.fromEntries(
    Object.entries(payload).map(([column, value]) => [
      column,
      columns[column].startsWith('json') ? JSON.stringify(value) : value,
    ])
  )
  if (operation === 'create') {
    await TARGETS[target_table].beforeCreate?.(db, payload)
    return (await insert(db, target_table, values)).id
  }
  if (operation === 'merge') {
    await repoint(db, target_table, merge_source_id, target_id)
    await db.query(`DELETE FROM ${target_table} WHERE id = $1`, [merge_source_id])
  }
  if (Object.keys(values).length) await update(db, target_table, target_id, values)
  return target_id
}

/**
 * Propose Edits: each is one operation on one row of a product table.
 *
 * Every Edit is checked before any is stored: its payload against the target's
 * columns, and then the whole batch is tried out on the database in order and
 * rolled back, so a value the table refuses (a status that does not exist, a
 * malformed date, a slug already taken) is caught here and not after approval.
 * One bad Edit stores none.
 *
 * @param {{ runId: string, edits: Array<{
 *   operation: 'create'|'update'|'merge'|'status',
 *   target_table?: 'gov_provisions'|'gov_initiatives'|'gov_initiative_provisions',
 *                                      // default: the table of the Candidate's kind, else gov_provisions
 *   target_id?: string,                // update, status, merge: the row written
 *   merge_source_id?: string,          // merge: the row folded into target_id and deleted
 *   candidate_id?: string,             // the Candidate the Edit is about
 *   payload?: Record<string, unknown>, // column -> value, only the fields written
 *   sources?: Record<string, string[] | 'TO VERIFY'>, // see below
 *   left_empty?: Record<string, string>, // see below
 *   class: string,                    // 'identity', 'dates', 'category', 'description'...
 *   confidence: number,                // 0 to 1
 * }> }} options
 *   create: with candidate_id (accepted, no row and no create Edit waiting), the payload starts
 *     from the Candidate (entity_id, title, slug = key, tagline, status) and
 *     `payload` adds to it or overrides it. Without, the payload is the row.
 *     A row of gov_initiative_provisions says an Initiative targets a
 *     Provision: { initiative_id, provision_id, effect: creates|changes|ends },
 *     with sources.
 *   update: sets the payload's fields on target_id.
 *   status: payload is exactly { status }.
 *   merge: what refers to merge_source_id is re-pointed to target_id, the
 *     source is deleted, and the payload's fields, if any, are set on the target.
 *   sources: where each fact was read, payload field -> the URLs of the pages
 *     read for it, or 'TO VERIFY' for a value recalled from memory. An update
 *     must give them, and so must any Edit on gov_initiative_provisions; the
 *     others may. When given, every payload field has one, and a 'TO VERIFY'
 *     caps confidence at 0.5.
 *   left_empty: the fields researched and left empty, field -> the reason in
 *     one sentence (no page gives it, or there is no bound on that side). On
 *     an update only, for fields enrichment sets that are empty on the row and
 *     not in the payload. An update may hold nothing else. findProvisions
 *     and findInitiatives stop listing the field as lacking unless the Edit
 *     is rejected. On an Initiative, "targets" is such a field: it is empty
 *     while the Initiative targets no Provision.
 * @returns the gov_pipeline_edits rows, all pending, in the order given: the
 *   order they will be applied in.
 */
export async function proposeEdits(db, { runId, edits }) {
  await existing(db, 'gov_pipeline_runs', runId)

  const records = await dryRun(db, async () => {
    const tried = []
    for (const proposed of edits) {
      const record = await checked(db, runId, proposed)
      await write(db, record)
      tried.push(record)
    }
    return tried
  })

  return inTransaction(db, async () => {
    const rows = []
    for (const record of records) {
      rows.push(
        await insert(db, 'gov_pipeline_edits', {
          ...record,
          payload: JSON.stringify(record.payload),
          sources: JSON.stringify(record.sources),
          left_empty: JSON.stringify(record.left_empty),
        })
      )
    }
    return rows
  })
}

/**
 * Pending Edits for review, least confident first; equally confident ones in
 * the order they were proposed.
 *
 * @param {{ runId?: string, entity?: string }} options  Narrow to one Run or
 *   one Entity (id, slug or name). With neither, every pending Edit.
 * @returns gov_pipeline_edits rows, each with:
 *   candidate     its gov_pipeline_candidates row, or null
 *   target        the label of the row it writes ({ id, title, slug }; for a
 *                 targeted Provision { id, initiative_id, provision_id,
 *                 effect }); null for a create
 *   merge_source  the same for the row a merge folds in; null otherwise
 *   current       the values the payload's fields have now on the target;
 *                 null for a create
 */
export async function listPendingEdits(db, { runId, entity } = {}) {
  const values = []
  const where = [`e.state = 'pending'`]
  if (runId) where.push(`e.run_id = $${values.push(runId)}`)
  if (entity) where.push(`r.entity_id = $${values.push(await entityId(db, entity))}`)

  const edits = await all(
    db,
    `SELECT e.*, to_jsonb(c) AS candidate
     FROM gov_pipeline_edits e
     JOIN gov_pipeline_runs r ON r.id = e.run_id
     LEFT JOIN gov_pipeline_candidates c ON c.id = e.candidate_id
     WHERE ${where.join(' AND ')}
     ORDER BY e.confidence, e.seq`,
    values
  )
  for (const edit of edits) {
    const { label } = TARGETS[edit.target_table]
    const row = (id, columns) =>
      id ? one(db, `SELECT ${quoted(columns)} FROM ${edit.target_table} WHERE id = $1`, [id]) : null
    edit.target = (await row(edit.target_id, label)) ?? null
    edit.merge_source = (await row(edit.merge_source_id, label)) ?? null
    const fields = Object.keys(edit.payload)
    edit.current = edit.target_id ? (fields.length ? await row(edit.target_id, fields) : {}) : null
  }
  return edits
}

/**
 * Approve or reject pending Edits: the ones named, or all pending Edits of a
 * Run. Naming an Edit that is not pending throws and decides nothing.
 *
 * @param {{ ids?: string[], runId?: string, decision: 'approve'|'reject', by: string }} options
 *   by: who decided, stored on the Edit.
 * @returns the decided gov_pipeline_edits rows.
 */
export async function decideEdits(db, { ids, runId, decision, by }) {
  const state = { approve: 'approved', reject: 'rejected' }[decision]
  if (!state) throw new Error(`decision is approve or reject, not "${decision}"`)
  if (!ids && !runId) throw new Error('decideEdits needs ids or runId')

  if (ids) {
    for (const id of ids) {
      const edit = await existing(db, 'gov_pipeline_edits', id)
      if (edit.state !== 'pending') throw new Error(`Edit ${id} is not pending: it is ${edit.state}`)
    }
  }
  return all(
    db,
    `UPDATE gov_pipeline_edits SET state = $1, decided_by = $2, decided_at = now()
     WHERE state = 'pending' AND ${ids ? 'id = ANY($3::uuid[])' : 'run_id = $3'}
     RETURNING *`,
    [state, by, ids ?? runId]
  )
}

/**
 * Apply approved Edits in the order they were proposed, one transaction each:
 * write the product row, store its id on the Edit and (for a create) on the
 * Edit's Candidate, put the new row under its parent's row (the Candidate's
 * parent_key) and its children's rows under it, mark the Edit applied. If one
 * fails, the ones before it stay applied and the error is thrown.
 *
 * This is the only code that writes researched data to a product table.
 *
 * @param {{ ids?: string[], runId?: string, entity?: string }} options  Which
 *   Edits: the ones named (one that is not approved throws and applies
 *   nothing), or the approved Edits of a Run, or those of an Entity (id, slug
 *   or name). One of the three is required: nothing applies everything.
 * @returns the applied gov_pipeline_edits rows, in the order applied.
 */
export async function applyEdits(db, { ids, runId, entity } = {}) {
  if (!ids && !runId && !entity) throw new Error('applyEdits needs ids, runId or entity')

  if (ids) {
    for (const id of ids) {
      const edit = await existing(db, 'gov_pipeline_edits', id)
      if (edit.state !== 'approved') throw new Error(`Edit ${id} is not approved: it is ${edit.state}`)
    }
  }
  const [scope, value] = ids
    ? ['e.id = ANY($1::uuid[])', ids]
    : runId
      ? ['e.run_id = $1', runId]
      : ['e.run_id IN (SELECT id FROM gov_pipeline_runs WHERE entity_id = $1)', await entityId(db, entity)]
  const approved = await all(
    db,
    `SELECT e.id FROM gov_pipeline_edits e WHERE e.state = 'approved' AND ${scope} ORDER BY e.seq`,
    [value]
  )
  ids = approved.map((e) => e.id)

  const applied = []
  for (const id of ids) {
    applied.push(
      await inTransaction(db, async () => {
        const edit = await one(
          db,
          `SELECT * FROM gov_pipeline_edits WHERE id = $1 AND state = 'approved' FOR UPDATE`,
          [id]
        )
        if (!edit) throw new Error(`Edit ${id} is not approved`)
        const targetId = await write(db, edit)
        if (edit.operation === 'create' && edit.candidate_id) {
          await update(db, 'gov_pipeline_candidates', edit.candidate_id, {
            [TARGETS[edit.target_table].candidateLink]: targetId,
          })
          await linkParents(db, edit.target_table, edit.candidate_id)
        }
        return update(db, 'gov_pipeline_edits', id, {
          target_id: targetId,
          state: 'applied',
          applied_at: new Date(),
        })
      })
    )
  }
  return applied
}

// ============================================================================
// Enrichment: what there is to describe, and the Categories to choose from
// ============================================================================

// The fields enrichment sets on each table, and when a row (p) lacks each. A
// null date is a fact on some rows (no bound on that side, work not started),
// so the status decides. "targets" is not a column: it stands for the
// Initiative's rows in gov_initiative_provisions.
const ENRICHED = {
  gov_provisions: {
    starts_on: `p.starts_on IS NULL AND p.status <> 'planned'`,
    ends_on: `p.ends_on IS NULL AND p.status = 'ended'`,
    category_id: `p.category_id IS NULL`,
    description: `p.description IS NULL`,
  },
  gov_initiatives: {
    administration_id: `p.administration_id IS NULL`,
    started_on: `p.started_on IS NULL AND p.status <> 'planned'`,
    target_on: `p.target_on IS NULL`,
    ended_on: `p.ended_on IS NULL AND p.status IN ('delivered', 'dropped')`,
    planned_cost: `p.planned_cost IS NULL`,
    actual_cost: `p.actual_cost IS NULL AND p.status IN ('delivered', 'dropped')`,
    description: `p.description IS NULL`,
    targets: `NOT EXISTS (SELECT 1 FROM gov_initiative_provisions ip WHERE ip.initiative_id = p.id)`,
  },
}

// Whether a field enrichment sets is empty on a row of `table`.
async function isEmpty(db, table, row, field) {
  if (table === 'gov_initiatives' && field === 'targets') {
    return !(await one(db, `SELECT 1 FROM gov_initiative_provisions WHERE initiative_id = $1`, [row.id]))
  }
  return row[field] === null
}

// The fields of `lacking` asked for, checked against what enrichment sets on `table`.
function enrichedFields(table, lacking) {
  const set = Object.keys(ENRICHED[table])
  const fields = lacking === 'any' || lacking === undefined ? set : lacking
  for (const field of fields) {
    if (!set.includes(field)) throw new Error(`"${field}" is not a field enrichment sets (${set.join(', ')})`)
  }
  return fields
}

// SQL for the fields a row p of `table` lacks, as a text[]: the field is empty,
// no pending or approved Edit sets it, and no Edit that was not rejected
// leaves it empty with a reason.
const lackingSql = (table) =>
  `array_remove(ARRAY[${Object.entries(ENRICHED[table])
    .map(
      ([field, empty]) =>
        `CASE WHEN ${empty} AND NOT EXISTS (
           SELECT 1 FROM gov_pipeline_edits e
           WHERE (e.target_table = '${table}' AND e.target_id = p.id
                  AND (
                    (e.state IN ('pending', 'approved') AND e.payload ? '${field}')
                    OR (e.state <> 'rejected' AND e.left_empty ? '${field}')
                  ))
              ${
                field === 'targets'
                  ? `OR (e.target_table = 'gov_initiative_provisions' AND e.operation = 'create'
                         AND e.state IN ('pending', 'approved') AND e.payload ->> 'initiative_id' = p.id::text)`
                  : ''
              }
         ) THEN '${field}' END`
    )
    .join(', ')}], NULL)`

// SQL for the empty fields research left so on a row p of `table`, field -> reason.
const leftEmptySql = (table) =>
  `(SELECT coalesce(jsonb_object_agg(l.key, l.value ORDER BY e.seq), '{}'::jsonb)
    FROM gov_pipeline_edits e, jsonb_each_text(e.left_empty) l
    WHERE e.target_table = '${table}' AND e.target_id = p.id AND e.state <> 'rejected')`

// SQL for the accepted Candidates of a row p of `table`, with their Mentions
// and their keys. $4 is ACCEPTED_VERDICTS. No row when there is none.
const acceptedSql = (table) =>
  `SELECT json_agg(to_jsonb(c) || jsonb_build_object('mentions', (
            SELECT coalesce(jsonb_agg(m ORDER BY m.seen_on, m.wording), '[]'::jsonb)
            FROM gov_pipeline_mentions m WHERE m.candidate_id = c.id
          )) ORDER BY c.key) AS candidates,
          array_agg(c.key) AS keys
   FROM gov_pipeline_candidates c
   WHERE c.${TARGETS[table].candidateLink} = p.id AND c.kind = '${TARGETS[table].candidateKind}'
     AND c.verdict = ANY($4)`

// The ids of a Category and everything under it. `category`: id, path or title.
function categoriesUnder(categories, category) {
  const matches = categories.filter(
    (c) => c.id === category || [c.path, c.title].some((name) => name.toLowerCase() === category.toLowerCase())
  )
  if (matches.length !== 1) {
    throw new Error(`"${category}" names ${matches.length} Categories: ${matches.map((c) => c.path).join('; ') || 'none'}`)
  }
  const [{ path }] = matches
  return categories.filter((c) => c.path === path || c.path.startsWith(`${path} > `)).map((c) => c.id)
}

// The nodes of a Category tree, parents before children, each with the key of
// its parent, its path and its place in display order.
function flattenTree(tree) {
  const nodes = []
  const walk = (children, parent_key, above) => {
    for (const { key, title, description = null, children: below = [] } of children) {
      if (!key || !title) throw new Error(`A Category needs a key and a title (under "${above.join(' > ') || 'the root'}")`)
      if (nodes.some((n) => n.key === key)) throw new Error(`Two Categories have the key "${key}"`)
      const path = [...above, title]
      nodes.push({ key, parent_key, title, description, order_index: nodes.length, path: path.join(' > ') })
      walk(below, key, path)
    }
  }
  walk(tree, null, [])
  return nodes
}

/**
 * Make tax_categories match a Category tree (categories-tree.mjs), matching
 * rows to nodes by key: a node with a new key is created; a row whose node
 * changed is renamed, moved or reordered in place, keeping its id; a row whose
 * key is not in the tree is deleted. All of it or, if anything throws, none.
 *
 * Throws, changing nothing, when a row to delete is still pointed at (by a
 * Provision, an Idea...): move those to another Category first.
 *
 * @param {Array} tree  see categories-tree.mjs for a node's fields.
 * @returns {Promise<{ created: string[], changed: Array<{ path: string, fields: string[] }>,
 *   deleted: string[], unchanged: number }>}  Categories by path; `fields` are
 *   the columns that changed.
 */
export async function syncCategories(db, tree) {
  const nodes = flattenTree(tree)
  return inTransaction(db, async () => {
    const before = await findCategories(db)
    const rows = Object.fromEntries(
      (await all(db, `SELECT * FROM tax_categories`)).map((row) => [row.key, row])
    )
    const result = { created: [], changed: [], deleted: [], unchanged: 0 }

    const ids = {}
    for (const { key, parent_key, path, ...fields } of nodes) {
      const record = { ...fields, parent_id: parent_key ? ids[parent_key] : null }
      const row = rows[key]
      if (!row) {
        ids[key] = (await insert(db, 'tax_categories', { key, ...record })).id
        result.created.push(path)
        continue
      }
      ids[key] = row.id
      const differing = Object.keys(record).filter((f) => JSON.stringify(row[f]) !== JSON.stringify(record[f]))
      if (!differing.length) {
        result.unchanged++
        continue
      }
      await update(db, 'tax_categories', row.id, Object.fromEntries(differing.map((f) => [f, record[f]])))
      result.changed.push({ path, fields: differing })
    }

    const gone = before.filter((c) => !(c.key in ids))
    if (gone.length) {
      const goneIds = gone.map((c) => c.id)
      const references = await all(
        db,
        `SELECT cl.relname AS table, att.attname AS column
         FROM pg_constraint con
         JOIN pg_class cl ON cl.oid = con.conrelid
         JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = con.conkey[1]
         WHERE con.contype = 'f' AND con.confrelid = 'tax_categories'::regclass AND cl.relname <> 'tax_categories'`
      )
      const held = []
      for (const { table, column } of references) {
        const users = await all(
          db,
          `SELECT "${column}" AS id, count(*)::int AS n FROM ${table} WHERE "${column}" = ANY($1::uuid[]) GROUP BY 1`,
          [goneIds]
        )
        for (const { id, n } of users) held.push(`"${gone.find((c) => c.id === id).path}" (${n} in ${table})`)
      }
      if (held.length) throw new Error(`Categories to delete are still in use: ${held.join(', ')}`)
      // Children go with their parent (the foreign key cascades), so a row may
      // already be gone when its turn comes.
      await db.query(`DELETE FROM tax_categories WHERE id = ANY($1::uuid[])`, [goneIds])
      result.deleted = gone.map((c) => c.path)
    }
    return result
  })
}

/**
 * The Category tree, flattened. It is the same for every Entity.
 *
 * @param {{ text?: string }} options  text: part of a path, case ignored.
 * @returns {Promise<Array<{ id: string, key: string, parent_id: string | null, title: string,
 *   path: string, description: string | null }>>}
 *   by path. path is the titles from the root, joined by " > ".
 */
export async function findCategories(db, { text } = {}) {
  return all(
    db,
    `WITH RECURSIVE tree AS (
       SELECT id, key, parent_id, title, title AS path, description
       FROM tax_categories WHERE parent_id IS NULL
       UNION ALL
       SELECT c.id, c.key, c.parent_id, c.title, tree.path || ' > ' || c.title, c.description
       FROM tax_categories c JOIN tree ON c.parent_id = tree.id
     )
     SELECT * FROM tree ${text ? `WHERE position(lower($1) in lower(path)) > 0` : ''} ORDER BY path`,
    text ? [text.trim()] : []
  )
}

/**
 * Accepted Provisions of an Entity: the ones a Candidate with an accepted
 * Verdict points at. Each comes with what enrichment needs to start: the
 * fields it lacks and the Mentions already stored for it.
 *
 * @param {{
 *   entity: string,                    // id, slug or name
 *   key?: string,                      // one Provision: its slug, or the key of a Candidate of it
 *   lacking?: 'any' | string[],        // only Provisions lacking one of these fields, or any field
 *   category?: string,                 // a Category's id, path or title
 * }} options
 *   lacking: fields are starts_on, ends_on, category_id, description. A field
 *     is lacking when it is empty, no pending or approved Edit sets it, and no
 *     Edit that was not rejected leaves it empty with a reason.
 *     starts_on is not lacking on a planned Provision; ends_on is lacking only
 *     on an ended one.
 *   category: only Provisions under that Category, and the ones with no
 *     Category yet: nothing stored says which policy area those are in.
 * @returns rows by title:
 *   { id, entity_id, title, slug, tagline, status, starts_on, ends_on,
 *     description, category_id }      the gov_provisions columns, dates as YYYY-MM-DD
 *   category     the Category's path, or null
 *   lacking      the fields it lacks
 *   left_empty   the empty fields research left so, field -> the reason
 *   candidates  its gov_pipeline_candidates rows, each with `mentions`
 */
export async function findProvisions(db, { entity, key, lacking, category }) {
  const id = await entityId(db, entity)
  const fields = enrichedFields('gov_provisions', lacking)
  const categories = await findCategories(db)
  const under = category && categoriesUnder(categories, category)

  const rows = await all(
    db,
    `SELECT p.id, p.entity_id, p.title, p.slug, p.tagline, p.status,
            p.starts_on::text, p.ends_on::text, p.description, p.category_id,
            ${lackingSql('gov_provisions')} AS lacking,
            ${leftEmptySql('gov_provisions')} AS left_empty,
            accepted.candidates
     FROM gov_provisions p
     JOIN LATERAL (${acceptedSql('gov_provisions')}) accepted ON accepted.candidates IS NOT NULL
     WHERE p.entity_id = $1
       AND ($2::text IS NULL OR p.slug = $2 OR $2 = ANY(accepted.keys))
       AND ($3::uuid[] IS NULL OR p.category_id IS NULL OR p.category_id = ANY($3))
     ORDER BY p.title, p.slug`,
    [id, key ?? null, under ?? null, ACCEPTED_VERDICTS]
  )
  const paths = Object.fromEntries(categories.map((c) => [c.id, c.path]))
  return rows
    .filter((row) => lacking === undefined || row.lacking.some((field) => fields.includes(field)))
    .map(({ lacking: lacked, left_empty, candidates, ...row }) => ({
      ...row,
      category: paths[row.category_id] ?? null,
      lacking: lacked,
      // A reason stops counting once the field has a value.
      left_empty: Object.fromEntries(Object.entries(left_empty).filter(([field]) => row[field] === null)),
      candidates,
    }))
}

/**
 * Accepted Initiatives of an Entity: the ones a Candidate with an accepted
 * Verdict points at. Each comes with what enrichment needs to start: the
 * fields it lacks, the Provisions it targets and the Mentions already stored
 * for it.
 *
 * @param {{
 *   entity: string,                    // id, slug or name
 *   key?: string,                      // one Initiative: its slug, or the key of a Candidate of it
 *   lacking?: 'any' | string[],        // only Initiatives lacking one of these fields, or any field
 *   category?: string,                 // a Category's id, path or title
 * }} options
 *   lacking: fields are administration_id, started_on, target_on, ended_on,
 *     planned_cost, actual_cost, description, targets. A field is lacking when
 *     it is empty, no pending or approved Edit sets it, and no Edit that was
 *     not rejected leaves it empty with a reason. started_on is not lacking on
 *     a planned Initiative; ended_on and actual_cost are lacking only on a
 *     delivered or dropped one. targets is lacking while the Initiative
 *     targets no Provision and no Edit waiting gives it one.
 *   category: only Initiatives that target a Provision under that Category,
 *     and the ones that target none yet: nothing stored says which policy
 *     area those are in.
 * @returns rows by title:
 *   { id, entity_id, administration_id, title, slug, tagline, status,
 *     started_on, target_on, ended_on, planned_cost, actual_cost, currency,
 *     description }                   the gov_initiatives columns, dates as YYYY-MM-DD
 *   administration  the name of the Administration that launched it, or null
 *   targets      the Provisions it targets: { id, provision_id, title, slug,
 *                entity_id, effect }, id being the gov_initiative_provisions row
 *   lacking      the fields it lacks
 *   left_empty   the empty fields research left so, field -> the reason
 *   candidates  its gov_pipeline_candidates rows, each with `mentions`
 */
export async function findInitiatives(db, { entity, key, lacking, category }) {
  const id = await entityId(db, entity)
  const fields = enrichedFields('gov_initiatives', lacking)
  const under = category && categoriesUnder(await findCategories(db), category)

  const rows = await all(
    db,
    `SELECT p.id, p.entity_id, p.administration_id, p.title, p.slug, p.tagline, p.status,
            p.started_on::text, p.target_on::text, p.ended_on::text,
            p.planned_cost::float8, p.actual_cost::float8, p.currency, p.description,
            (SELECT a.name FROM gov_administrations a WHERE a.id = p.administration_id) AS administration,
            (SELECT coalesce(jsonb_agg(jsonb_build_object(
                      'id', ip.id, 'provision_id', t.id, 'title', t.title, 'slug', t.slug,
                      'entity_id', t.entity_id, 'effect', ip.effect) ORDER BY t.title), '[]'::jsonb)
             FROM gov_initiative_provisions ip JOIN gov_provisions t ON t.id = ip.provision_id
             WHERE ip.initiative_id = p.id) AS targets,
            ${lackingSql('gov_initiatives')} AS lacking,
            ${leftEmptySql('gov_initiatives')} AS left_empty,
            accepted.candidates
     FROM gov_initiatives p
     JOIN LATERAL (${acceptedSql('gov_initiatives')}) accepted ON accepted.candidates IS NOT NULL
     WHERE p.entity_id = $1
       AND ($2::text IS NULL OR p.slug = $2 OR $2 = ANY(accepted.keys))
       AND ($3::uuid[] IS NULL
            OR NOT EXISTS (SELECT 1 FROM gov_initiative_provisions ip WHERE ip.initiative_id = p.id)
            OR EXISTS (SELECT 1 FROM gov_initiative_provisions ip JOIN gov_provisions t ON t.id = ip.provision_id
                       WHERE ip.initiative_id = p.id AND t.category_id = ANY($3)))
     ORDER BY p.title, p.slug`,
    [id, key ?? null, under || null, ACCEPTED_VERDICTS]
  )
  const empty = (row, field) => (field === 'targets' ? !row.targets.length : row[field] === null)
  return rows
    .filter((row) => lacking === undefined || row.lacking.some((field) => fields.includes(field)))
    .map(({ lacking: lacked, left_empty, candidates, ...row }) => ({
      ...row,
      lacking: lacked,
      // A reason stops counting once the field has a value.
      left_empty: Object.fromEntries(Object.entries(left_empty).filter(([field]) => empty(row, field))),
      candidates,
    }))
}

/**
 * The Administrations of an Entity, to say which one launched an Initiative.
 *
 * @param {{ entity: string, on?: string }} options  entity: id, slug or name.
 *   on: YYYY-MM-DD; only the Administration in office that day. A term
 *   includes its first day and not its last: on a handover day the incoming
 *   Administration is in office (as getAdministrationInOffice in
 *   app/src/lib/domain/initiative-delivery.ts).
 * @returns {Promise<Array<{ id: string, name: string, term_start: string,
 *   term_end: string | null, status: string }>>}  oldest first, dates as
 *   YYYY-MM-DD; with `on`, one row or none.
 */
export async function findAdministrations(db, { entity, on }) {
  return all(
    db,
    `SELECT id, name, term_start::date::text AS term_start, term_end::date::text AS term_end, status
     FROM gov_administrations
     WHERE entity_id = $1
       AND ($2::date IS NULL OR (term_start::date <= $2::date AND (term_end IS NULL OR $2::date < term_end::date)))
     ORDER BY term_start`,
    [await entityId(db, entity), on ?? null]
  )
}
