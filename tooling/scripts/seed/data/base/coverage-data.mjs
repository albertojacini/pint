/**
 * Coverage - BASE dataset
 *
 * What of an Entity Pint has looked at (see "Coverage" in GLOSSARY.md), one
 * row per Entity and root Category; a root with none was never looked at.
 *
 * - category: the key of a root Category (tooling/scripts/categories/tree.mjs).
 * - sweptOn: the day last swept. describedOn: the day last described; left out
 *   when only listed.
 *
 * Sample fixtures for development. The tests approve Sweeps of other roots.
 */

export const coverage = [
  { entity: 'Comune di Milano', category: 'transport-and-infrastructure', sweptOn: '2026-11-10', describedOn: '2026-11-20' },
  { entity: 'Comune di Milano', category: 'housing-and-urban-development', sweptOn: '2026-11-12' },
]
