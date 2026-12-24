/**
 * The check an icon Edit passes (edits.mjs): a Provision icon spec
 * (gov_provisions.icon) built only from the vocabulary, which is a rule in
 * git (app/src/lib/icons/vocabulary.mjs) that the pipeline never adds to.
 */

import { one, all } from '../db/sql.mjs'
import * as vocabulary from '../../../app/src/lib/icons/vocabulary.mjs'

const { glyphs, badges, logos, TEXT_MAX, TEXT_MAX_TAX, TAX_CATEGORY } = vocabulary

const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v)
const sameMark = (a, b) => (a?.glyph ?? null) === (b?.glyph ?? null) && (a?.text ?? null) === (b?.text ?? null)

// What is wrong with a mark, or nothing. `max`: the longest text allowed.
function markProblem(mark, max, what) {
  if (!isObject(mark) || Object.keys(mark).length !== 1 || !('glyph' in mark || 'text' in mark)) {
    return `${what} is a glyph or a text: { "glyph": "<Lucide name>" } or { "text": "<short name>" }`
  }
  if ('glyph' in mark && !Object.hasOwn(glyphs, mark.glyph)) return `${what}: glyph "${mark.glyph}" is not in the vocabulary`
  if ('text' in mark) {
    const length = [...String(mark.text ?? '')].length
    if (!length) return `${what}: an empty text`
    if (length > max) return `${what}: text "${mark.text}" is ${length} characters, over ${max}`
  }
}

// Whether a Category is the taxes Category or beneath it: where 4-letter acronyms (TARI) are allowed.
async function underTaxes(db, categoryId) {
  if (!categoryId) return false
  return !!(await one(
    db,
    `WITH RECURSIVE up AS (SELECT id, parent_id, key FROM tax_categories WHERE id = $1
                           UNION ALL SELECT c.id, c.parent_id, c.key FROM tax_categories c JOIN up ON c.id = up.parent_id)
     SELECT 1 FROM up WHERE key = $2`,
    [categoryId, TAX_CATEGORY]
  ))
}

/**
 * Check an icon spec for a Provision. Throws when it is not built from the
 * vocabulary: an unknown glyph, badge or logo, a text too long (3 characters,
 * 4 for a Provision under taxes), a badge on a logo, a color (no color is
 * stored: it follows the root Category).
 * @param {object} provision  the gov_provisions row.
 */
export async function checkIcon(db, provision, icon) {
  const fail = (message) => {
    throw new Error(`Icon of ${provision.title}: ${message}`)
  }
  if (!isObject(icon)) fail('a spec: { "mark", "badge"?, "tone"? } or { "logo" }')
  if ('logo' in icon) {
    if (Object.keys(icon).length !== 1) fail('a logo is the whole icon: { "logo": "<key>" } and nothing else')
    if (!Object.hasOwn(logos, icon.logo)) fail(`logo "${icon.logo}" is not in the vocabulary`)
    return
  }
  const extra = Object.keys(icon).filter((k) => !['mark', 'badge', 'tone'].includes(k))
  if (extra.length) fail(`${extra.join(', ')} is not part of an icon (no color is stored: the tile takes its root Category's)`)
  const max = (await underTaxes(db, provision.category_id)) ? TEXT_MAX_TAX : TEXT_MAX
  const problem = markProblem(icon.mark, max, 'the mark')
  if (problem) fail(problem)
  if ('badge' in icon) {
    const badgeProblem = markProblem(icon.badge, TEXT_MAX, 'the badge')
    if (badgeProblem && !/is not in the vocabulary/.test(badgeProblem)) fail(badgeProblem)
    if (!badges.some((b) => sameMark(b.mark, icon.badge))) fail(`badge ${JSON.stringify(icon.badge)} is not in the vocabulary's badges`)
    if (sameMark(icon.badge, icon.mark)) fail('a badge that repeats the mark tells nothing apart')
  }
  if ('tone' in icon && !/^#[0-9a-f]{6}$/i.test(icon.tone ?? '')) fail(`tone "${icon.tone}" is a color as #rrggbb`)
}

// What an icon looks like at a glance: its mark and badge, or its logo.
const look = (icon) => JSON.stringify(icon?.logo ? { logo: icon.logo } : { mark: icon?.mark ?? null, badge: icon?.badge ?? null })

/**
 * The siblings (same Entity, same Category) an icon would look the same as:
 * same mark and badge, or same logo, as their icon now or as proposed in a
 * pending Edit.
 * @returns warnings, one line each.
 */
export async function iconWarnings(db, provision, icon) {
  return (await iconWarningsOf(db, [{ provision, icon }]))[0]
}

/**
 * The warnings of several icons, as iconWarnings, in one query.
 * @param {{ provision: object, icon: object }[]} proposals  provision: the gov_provisions row.
 * @returns {string[][]} each proposal's warnings, in the order given.
 */
export async function iconWarningsOf(db, proposals) {
  const provisions = await all(
    db,
    `SELECT p.id, p.entity_id, p.category_id, p.title, p.icon AS current, e.icon AS proposed
     FROM gov_provisions p
     LEFT JOIN (SELECT DISTINCT ON (target_id) target_id, payload->'icon' AS icon FROM research_edits
                WHERE state IN ('pending', 'approved') AND payload ? 'icon' ORDER BY target_id, seq DESC) e ON e.target_id = p.id
     WHERE p.entity_id = ANY($1::uuid[]) ORDER BY p.title`,
    [[...new Set(proposals.map(({ provision }) => provision.entity_id))]]
  )
  return proposals.map(({ provision, icon }) =>
    provisions
      .filter((s) => s.entity_id === provision.entity_id && s.category_id === provision.category_id && s.id !== provision.id)
      .filter((s) => [s.current, s.proposed].some((other) => other && look(other) === look(icon)))
      .map((s) => `${provision.title} would look the same as its sibling ${s.title}: tell them apart with a badge`)
  )
}
