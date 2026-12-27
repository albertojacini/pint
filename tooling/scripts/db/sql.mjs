/**
 * Small SQL helpers shared by the scripts in tooling/scripts. `db` is a
 * connected pg client (see target.mjs).
 */

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const one = async (db, text, values) => (await db.query(text, values)).rows[0]
export const all = async (db, text, values) => (await db.query(text, values)).rows

/**
 * A day as YYYY-MM-DD: pg reads a date column as a Date at local midnight;
 * any other value is given back as it is.
 */
export const isoDay = (v) =>
  v instanceof Date ? `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}` : v

/** Whether a value is a day as YYYY-MM-DD. */
export const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v))

const stable = (v) =>
  Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' && !(v instanceof Date) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v

/** Whether two values are alike, objects whatever their keys' order (jsonb orders them its own way). */
export const same = (a, b) => JSON.stringify(stable(a ?? null)) === JSON.stringify(stable(b ?? null))

const quoted = (columns) => columns.map((c) => `"${c}"`).join(', ')

/** The record without its undefined fields. */
export const defined = (record) => Object.fromEntries(Object.entries(record).filter(([, v]) => v !== undefined))

/** Insert one row. @returns the row. */
export async function insert(db, table, record) {
  const columns = Object.keys(record)
  return one(
    db,
    `INSERT INTO ${table} (${quoted(columns)})
     VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
    Object.values(record)
  )
}

/** Set fields on the row `id`. Throws when there is no such row. @returns the row. */
export async function update(db, table, id, record) {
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
// a savepoint, so functions that write can call each other, a caller can wrap
// several of them into one piece of work, and a dry run can hold a commit.
// One map for every module, so their transactions nest on the same connection.
const depths = new WeakMap()

async function transaction(db, fn, { keep }) {
  const depth = depths.get(db) ?? 0
  const savepoint = `sp_${depth}`
  const [begin, commit, rollback] = depth
    ? [`SAVEPOINT ${savepoint}`, `RELEASE SAVEPOINT ${savepoint}`, `ROLLBACK TO SAVEPOINT ${savepoint}; RELEASE SAVEPOINT ${savepoint}`]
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

/** Whether the connection is inside a transaction (inTransaction or dryRun) now. */
export const inATransaction = (db) => (depths.get(db) ?? 0) > 0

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
