# Judge: relevance

A step of a Pass of Enrichment (`GLOSSARY.md`: Relevance, and "Pipeline": Pass, Gap). Relevance is a *judged* field of Provisions and Initiatives: chosen by the rubric below, never read in a Document. It stands alone: everything it needs is in the store.

## The rubric

How much of the Entity's public life the thing takes up, **relative to the Entity**: a village's only bus line can be at the top for that village.

| Level | Anchor | Examples, for a large city |
|---|---|---|
| 4 | Defines the Entity: most residents use it, pay for it or argue about it, and it is what an Administration is remembered for | The metro network; a new metro line; the congestion charge; hosting the Olympics |
| 3 | Known across the Entity: a large part of residents are touched, or a lasting change to a whole area or service | The tram network; regulated parking; one metro line; the redevelopment of a rail yard |
| 2 | Matters to those concerned: one group, one neighbourhood or one service, seldom in the city's debate | Bike sharing; taxi licences; a cycle route; the renovation of one square |
| 1 | Marginal: few people notice it, a technical or administrative matter | Votive lighting; driveway permits; exceptional transport permits |

A thing that is over keeps the level it had when it mattered: a dropped or ended record is judged for what it was, never lowered for being over.

A change to this table, its anchors or its examples raises `RELEVANCE_RUBRIC` in `tooling/scripts/enrichment/fields.mjs`, in the same pull request: every level is then judged again.

## Input

- The open relevance Gaps: `pnpm -s enrichment gaps list --pass <id> --outcome open`, those with `field` `relevance`.

## Output

- One outcome per Gap: `pnpm -s enrichment gaps record --gap <gap id> --json '{ "outcome": "proposed", "value": <1 to 4>, "confidence": 0.0-1.0 }'`. No Document is named. Every record has a level: never no fit, never not applicable.

## Done when

No relevance Gap of the Pass is open.
