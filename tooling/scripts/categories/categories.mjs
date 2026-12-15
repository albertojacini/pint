/**
 * The Category tree in a database: make tax_categories match the tree in git
 * (tree.mjs), and read it back. The command line in cli.mjs is a thin shell
 * over these functions; the seed calls syncCategories on the local database.
 *
 * Every function takes a connected pg client first (see ../db/target.mjs).
 * Nothing here depends on a research pipeline: the pipelines read the tree,
 * they do not write it.
 */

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

// How many transactions deep each connection is. Inside one, a transaction is
// a savepoint, so a sync can run inside a caller's dry run.
const depths = new WeakMap()

async function transaction(db, fn, { keep }) {
  const depth = depths.get(db) ?? 0
  const savepoint = `categories_${depth}`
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
 * kept, or, if it throws, none of it. They nest.
 * @returns what `fn` returns.
 */
export const inTransaction = (db, fn) => transaction(db, fn, { keep: true })

/**
 * Run `fn` and undo everything it wrote, whether it throws or not: what would
 * happen, without it happening.
 * @returns what `fn` returns.
 */
export const dryRun = (db, fn) => transaction(db, fn, { keep: false })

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
 * Make tax_categories match a Category tree (tree.mjs), matching rows to nodes
 * by key: a node with a new key is created; a row whose node changed is
 * renamed, moved or reordered in place, keeping its id; a row whose key is not
 * in the tree is deleted. All of it or, if anything throws, none.
 *
 * Throws, changing nothing, when a row to delete is still pointed at (by a
 * Provision, an Idea...): move those to another Category first.
 *
 * @param {Array} tree  see tree.mjs for a node's fields.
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
