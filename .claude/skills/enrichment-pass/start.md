# Start: the root and the Pass

The first step of a Pass of Enrichment (`GLOSSARY.md`, "Pipeline": Pass, Gap), run in the main context. It stands alone: everything it needs is the request and the store.

## Input

- The request: `<entity> <root category or subject>` ([SKILL.md](SKILL.md), "The request").

## Output

- The open Pass of the Entity and the root, with its Gaps: a new one, or the one an earlier session left.
- The next step to run.

## Steps

1. **The root.** Given a root's key or title, use it. Given a subject, read the tree (`pnpm -s categories find`), pick the node the subject falls under, and take the first segment of its path. Tell the user the mapping in one line. When the subject fits under two roots, ask which.
2. **The Pass.** `pnpm -s enrichment pass start --entity <entity> --category <root key>`. It returns the open Pass, a new one with its Gaps, or the one an earlier session left: keep its id. It is refused while a Sweep of the same Entity and root is open: tell the user, who approves that Sweep first.
3. **Where it stands.** `pnpm -s enrichment pass report <pass id>`, then go to the first step of the table in [SKILL.md](SKILL.md) whose input is not yet empty.

## Done when

The Pass is open, its id is known, and the next step is chosen from its report.
