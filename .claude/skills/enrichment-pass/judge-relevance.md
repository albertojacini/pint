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

- The Pass id.
- The set: `pnpm -s enrichment relevance set --pass <id>`. `to_judge` holds every record of the Entity under the root with an open relevance Gap: title, tagline, description, status, dates, an Initiative's costs and targets, a Provision's parent and children, `documents` (how many Documents it is found in) and `level`, the one it has now, if any. Values this Pass proposes and nobody has approved yet are in it. `standing` holds the records that have a level already: judge the new ones next to them. The store refuses the set while a read Gap has no outcome.

## Output

- The levels of the whole set, in one command: `pnpm -s enrichment relevance record --pass <id> --file <file>`, an array of `{ "gap_id": "<id>", "level": 1-4, "confidence": 0.0-1.0, "reason": "<one line>" }`, one per record of `to_judge`. The store refuses a set that leaves one out. No Document is named.

## Steps

One context judges the whole root, Provisions and Initiatives together: never one record at a time, never split between subagents.

1. **Read the whole set** before giving any level.
2. **Place the top first**: the few things the Entity would not be the same without. Then the marginal ones. Then the middle.
3. **Weigh each record** on four inputs, for this Entity and not in general:
   - who is touched: how many residents, how often, how deeply;
   - money: what it costs or brings in, against the Entity's other records;
   - how present it is in the Documents: `documents`, and whether others than the Entity write about it;
   - how hard it is to undo: a tunnel, a sale, a regulation renewed every year.

   No input decides alone. A missing cost or few Documents says that Pint knows little, not that the thing is small.
4. **Compare neighbours**: read each level's records side by side. One that stands out goes up or down. A child is seldom above its parent; an Initiative is judged on what it sets out to change, not on the level of its target.
5. **Reason**: one line per record, saying what put it there ("Used daily by most residents"), never repeating the level.
6. **Confidence**: 0.9 when the anchor plainly fits, 0.7 when a neighbouring level could be argued, 0.5 or less when the record says too little.

## Rules

- A root need not use all four levels: one with nothing that defines the Entity has no 4.
- Every record has a level: never no fit, never not applicable. When only the user can say, record the rest of the set with your best level at a low confidence, and say so in its reason.
- The level of a record in `standing` is not this Pass's to change: tell the user when one looks wrong next to the new ones.

## Done when

`relevance set` returns an empty `to_judge`. Go to [approval.md](approval.md).
