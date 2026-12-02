# Data contract

The timeline's data lives in `data/` as JSON. Every file is checked by a schema (`src/lib/schema.ts`) and by the rules below on every change (ADR-003, ADR-007). Generated files are never edited by hand: `npm run data:apply` rebuilds them, and CI fails when one is out of date. Rule ids are listed in `docs/GLOSSARY.md`.

## Files

| File | Holds | Edited by |
|---|---|---|
| `data/milestones.json` | Each milestone: `slug`, `name`, `aliases`, `category`, `org`, `date` (`year`, optional `month`), `type`, `description` (140 characters at most), `url` (https, allowed website), `link` (`status`: `verified` or `manual-check`; `checked` date) | People, in reviewed PRs |
| `data/connections.json` | Each connection: `id` (`<source>--<target>`), `source`, `target`, `relationship`, `status` (`verified` or `rejected`), `evidence` (`url`, `note`, `checked`, `method`: `design-phase`, `content-check` or `manual`; optional `quote` and `pageSha256`), and, only on a design-phase rejection that was lifted, `reinstated` (`date`, `approvedIn`: the URL of the approving pull request, `reason`) | People and the daily content check, in reviewed PRs; **only appended to** |
| `data/taxonomy.json` | Families, the 15 categories with their colours, eras, year buckets and headlines, relationship kinds, milestone types, and `defaultChain` (the chain shown without JavaScript) | People |
| `data/sources.json` | The allow-list: every website a card or a verified connection may link to, and why it is listed | People; a new website is a reviewed change |
| `data/published-ids.json` | Every milestone slug ever published, in the order published. A published `/m/<slug>/` never disappears | People: a new milestone's slug is appended in the same PR as the milestone (DATA-4). **Only appended to** |
| `data/generated/chains.json` | The lineage thread's chains, and the register of chain numbers (ADR-007) | `npm run data:apply`, from the data and the file's previous version |
| `data/generated/figures.json` | The figures line ("197 milestones · 15 categories · …") | `npm run data:apply` |
| `data/generated/release.json` | The data release for the hub: every milestone and the verified connections only (EV-1) | `npm run data:apply` |
| `packages/tokens/generated/lanes.css` | Lane and era colour classes, and the lane label backgrounds (D11) | `npm run data:apply` |

The design phase's records, used by the rules below. They were written once by the import and are never edited: their SHA-256 is pinned in `tests/data/data.test.ts`, and CI compares them byte for byte with `main`.

| File | Holds | Used by |
|---|---|---|
| `tests/fixtures/design-phase-evidence.json` | Each design-phase connection's `id`, `status`, evidence `url` and `note` | EV-5 |
| `tests/fixtures/rejected-18.json` | The 18 connections rejected in the design phase, with the date and page of each rejection | EV-4 |
| `tests/fixtures/seed-graph.json` | The reference page's milestones and connections | the golden chain test (T2) |
| `tests/fixtures/reference-chains.json` | The reference implementation's 44 chains, in its order | T2 golden, T2 live |

A milestone's slug is fixed when it is first published; renaming a milestone keeps its slug.

## Rules

| Rule | What it enforces |
|---|---|
| DATA-1 | Milestone slugs and names are unique |
| DATA-2 | Every category, type and relationship is in the taxonomy |
| DATA-3 | Every milestone links an https page on the allow-list, checked no later than today |
| DATA-4 | Every published slug still exists, is listed once, and every milestone is listed; the list is only appended to |
| DATA-5 | The taxonomy is consistent (families, buckets, eras, headlines, the default chain's milestones) |
| DATA-6 | The allow-list names each website once |
| EV-1 | Only verified connections reach the chains, the pages and the data release (`release.json`) |
| EV-2 | A verified connection cites an https page on the allow-list, a note, and a check date that is not in the future |
| EV-3 | Both milestones exist; the source is not later than the target (by year); no self-links, duplicates or two-way pairs |
| EV-4 | The 18 connections rejected in the design phase stay rejected, unless reinstated with new evidence dated after the rejection and approved in a reviewed PR; the baseline lists each rejection once |
| EV-5 | Evidence marked `design-phase` has the `url` and `note` the design phase recorded; any other evidence has a verbatim quote naming the earlier milestone (or an alias) as a whole word, and the fetched page's SHA-256 |
| EV-6 | Every live chain and background branch is a verified connection, and `defaultChain` is a live chain |
| EV-7 | (Phase 2) Every thread, panel row and "Source" link on a built page is verified |
| EV-8 | The figures line is computed from the data |
| CC-4 | Against the version before it, connections, published ids and chain numbers are only appended to: none removed, reordered, re-pointed or renumbered. Design-phase evidence is not edited at all (not even its check date). New evidence means a fetched page's quote or hash that the version before did not have; a new check date or note is not new evidence. A relationship changes only with new evidence that states it. A rejected connection becomes verified again only with new evidence, and one that was reinstated before also needs a new reinstatement record dated after the last (EV-4 decides where a record is required: only on the 18 design-phase rejections). The design-phase records above are unchanged |

CC-4 needs the version before the change, so it runs in CI (`scripts/data/check-append-only.ts`): a pull request against the base it is merged with, and every push to `main` against the commit before it. Run it locally against your copy of `main` with `node scripts/data/check-append-only.ts --base-ref origin/main`.

CC-4 reads the version before the change with the change's own schemas. A change to a file's shape that the old data does not meet therefore goes in three pull requests: one whose schema accepts both the old and the new shape, one that moves the data to the new shape, and one that drops the old shape.

The design phase's evidence notes are paraphrases. Those 107 connections are published as `method: design-phase` (D6); the daily content check backfills verbatim quotes over time.

## The thread's chains

`data/generated/chains.json` is built with the approved design's reference algorithm, unchanged:

- verified connections only;
- 3 or 4 milestones, following connections forward, spanning at least 3 years;
- searched depth-first from each milestone that has a verified connection, taken in UTF-16 order of the milestones' **names**, following connections in file order;
- up to 5 background branches per chain: for each milestone of the chain in turn, its verified connections to later milestones outside the chain, then to earlier ones.

The file has `from`, the SHA-256 of the exact input the chains were built from (the milestones' slugs, names and years, and the verified connections' ids, sources and targets); `order`, how the chains are numbered; and `chains`. A live entry has `index`, `status: "live"`, `nodes` (slugs), `edges` (connection ids), `ctx` (`[milestone index, 1 later or 0 earlier, connection id]`) and `years`. A retired entry has only `index`, `status: "retired"` and `nodes`.

**Chain numbers are append-only (ADR-007).** `chains.json` is the register of every number given out:

- the 44 chains of the design phase keep the reference's numbers, so chain 38 is Transformer → GPT-2 → GPT-3 → InstructGPT / RLHF, as on the approved screenshots;
- a chain the builder finds for the first time takes the next number;
- a chain that is no longer built (a connection was rejected) is retired: its entry stays, the thread never draws it, and its number is never given to another chain. If it is built again, it gets its number back.

The generator carries the numbers forward from the file's previous version, so `chains.json` is rebuilt from the data and from itself, never from the data alone.

## The data release for the hub

The hub draws its own thread from a pinned data release of this repository: a git tag. The hub reads `data/generated/release.json`, which holds the milestones (`slug`, `name`, `year`) and the verified connections only (`id`, `source`, `target`, `relationship`), and `data/generated/chains.json`. It never reads `data/connections.json`, which keeps the rejected connections so they are never proposed again. The `schemaVersion` of each file changes when its shape changes incompatibly.

## Adding to the data

1. Add the milestone or connection at the end of its file. Never reorder `data/connections.json`.
2. A new milestone's slug is appended to `data/published-ids.json` in the same PR.
3. A new connection needs a page that states the relationship: its `evidence` has the `url`, a short `note`, the `checked` date, `method: manual` (or `content-check`), a verbatim `quote` naming the earlier milestone, and the page's `pageSha256`. The same applies when a connection's relationship or design-phase evidence changes.
4. A new website goes on `data/sources.json` in the same PR.
5. Run `npm run data:apply`, then `npm run gate`, and open a PR. CI also runs CC-4 against `main`.
