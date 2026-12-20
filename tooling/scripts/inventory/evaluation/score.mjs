/**
 * Scores the Candidates of one Entity against a gold file: what Resolution
 * got wrong, as six lists rather than a number.
 *
 * A gold file (gold/*.json) is, for one Entity and one root Category, the list
 * of the things that are right: each with key, title, names, kind (the track,
 * provision or initiative, also on a rejected entry), Verdict (provision,
 * initiative, neither, other-entity; null on a draft entry not yet settled),
 * Category key (null when not known yet, taken as under the root) and, on a
 * Provision that has one, parent: the key of the gold entry it sits under.
 *
 * Matching is by name: a gold entry and a Candidate answer to each other when
 * their titles and names share one, ignoring case, accents and punctuation.
 * Each gold entry is paired with at most one Candidate, preferring the same
 * Verdict, then the same track (a rejected Candidate fits either track), so a
 * name that is both a Provision and an Initiative pairs each with its own.
 * What is left over is then read:
 *   missing    a gold entry no Candidate answers to
 *   extra      a Candidate that answers to no gold entry
 *   split      a gold entry answered by more than one Candidate of its track
 *   merged     a Candidate answering to more than one gold entry of its track
 *   wrongKind  a pair whose Verdicts differ (never on a gold entry with none)
 *   wrongParent  a pair, both Provisions, whose parents differ: the gold
 *              entry's parent is not paired with the Candidate's, or only one
 *              of the two has a parent. A gold parent no Candidate is paired
 *              with is not counted here: it is already missing.
 * A Candidate still open (no Verdict) fits either track and, paired, is of the
 * wrong kind.
 */

const normalize = (name) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const namesOf = (thing) => new Set([thing.title, ...thing.names].map(normalize))

const track = (candidate) => (['provision', 'initiative'].includes(candidate.verdict) ? candidate.verdict : null)

const sameTrack = (g, c) => track(c.candidate) === null || track(c.candidate) === g.entry.kind

const quality = (g, c) => (c.candidate.verdict === g.entry.verdict ? 2 : sameTrack(g, c) ? 1 : 0)

/**
 * @param gold the parsed gold file ({ entries })
 * @param candidates [{ key, title, names, category, verdict, parent_key? }], category by key
 * @param categoriesUnderRoot Set of the keys of the gold file's root Category
 *   and every Category beneath it. Only what is under it is scored.
 * @returns {{ missing, extra, split: {gold, candidates}[], merged: {candidate, gold}[], wrongKind: {gold, candidate}[],
 *   wrongParent: {gold, candidate, expected, got}[]  expected and got: the key of the Candidate that should be, and
 *     is, the parent (null for none) }}
 */
export function score(gold, candidates, categoriesUnderRoot) {
  const golds = gold.entries
    .filter((entry) => entry.category === null || categoriesUnderRoot.has(entry.category))
    .map((entry) => ({ entry, names: namesOf(entry), links: [] }))
  const cands = candidates
    .filter((candidate) => categoriesUnderRoot.has(candidate.category))
    .map((candidate) => ({ candidate, names: namesOf(candidate), links: [] }))
  for (const g of golds) {
    for (const c of cands) {
      if (![...g.names].some((n) => c.names.has(n))) continue
      g.links.push(c)
      c.links.push(g)
    }
  }
  const edges = golds.flatMap((g) => g.links.map((c) => ({ g, c, quality: quality(g, c) })))
  edges.sort((a, b) => b.quality - a.quality)
  for (const { g, c } of edges) {
    if (!g.pair && !c.pair) [g.pair, c.pair] = [c, g]
  }
  // A Candidate left over that answers to a gold entry is a second piece of it.
  for (const c of cands) {
    if (c.pair) continue
    const g = c.links.find((g) => g.pair && sameTrack(g, c))
    if (g) (g.pieces ??= [g.pair]).push(c)
  }
  // A gold entry left over that answers to a Candidate was swallowed by it.
  for (const g of golds) {
    if (g.pair) continue
    const c = g.links.find((c) => c.pair && sameTrack(g, c))
    if (c) (c.swallowed ??= [c.pair]).push(g)
  }
  // Parents: of the pairs that are Provisions on both sides.
  const goldByKey = new Map(golds.map((g) => [g.entry.key, g]))
  const wrongParent = []
  for (const g of golds) {
    if (g.entry.verdict !== 'provision' || g.pair?.candidate.verdict !== 'provision') continue
    const got = g.pair.candidate.parent_key ?? null
    const parent = g.entry.parent ? goldByKey.get(g.entry.parent) : null
    if (g.entry.parent && !parent?.pair) continue
    const expected = parent ? parent.pair.candidate.key : null
    if (expected !== got) wrongParent.push({ gold: g.entry, candidate: g.pair.candidate, expected, got })
  }
  return {
    missing: golds.filter((g) => !g.pair && !g.links.some((c) => c.pair && sameTrack(g, c))).map((g) => g.entry),
    extra: cands.filter((c) => !c.pair && !c.links.some((g) => g.pair && sameTrack(g, c))).map((c) => c.candidate),
    split: golds.filter((g) => g.pieces).map((g) => ({ gold: g.entry, candidates: g.pieces.map((c) => c.candidate) })),
    merged: cands.filter((c) => c.swallowed).map((c) => ({ candidate: c.candidate, gold: c.swallowed.map((g) => g.entry) })),
    wrongKind: golds
      .filter((g) => g.pair && g.entry.verdict !== null && g.pair.candidate.verdict !== g.entry.verdict)
      .map((g) => ({ gold: g.entry, candidate: g.pair.candidate })),
    wrongParent,
  }
}
