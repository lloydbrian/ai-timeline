# The AI Timeline

AI milestones from 2012 to today, and the connections between them, each connection backed by a page that says so. It will be served at `ai.lloydbriantech.cloud`, part of the lloydbriantech family of sites.

**Status:** Phase 1 (data and rules). The data, its rules, the thread's chains and the design tokens are here; the pages come in Phase 2. The plan is [docs/build/PLAN.md](docs/build/PLAN.md); the decisions are in [docs/decisions/](docs/decisions/INDEX.md).

## The evidence rule

A lineage connection is published only with a fetched page that explicitly states the relationship (ADR-003). Connections the design phase could not source are kept as `rejected`, with the reason, so they are never proposed again. The tests enforce this on every change; see [docs/data-contract.md](docs/data-contract.md).

## Getting started

You need Node 22 (22.18 or later; see `.nvmrc`).

```bash
npm ci                 # install the exact versions in package-lock.json, without install scripts
npm run gate           # type check, every test, the data rules and the token drift check
npm run controls       # break each rule on purpose and see its named test fail (ADR-008)
npm run data:check     # are the generated files up to date? (writes nothing)
npm run data:apply     # rebuild them after a data change
```

## Layout

| Path | What it holds |
|---|---|
| `data/` | Milestones, connections, taxonomy, the allow-list of websites, published ids; `generated/` is built from them: the thread's chains (numbered append-only, ADR-007), the figures line and the hub's data release |
| `src/lib/` | The schemas, the evidence rule, the chain builder, figures, colour arithmetic |
| `packages/tokens/` | The family's design tokens, the timeline's own colours, the contrast pairs, the drift check |
| `scripts/` | The data import, the generator, the checks, the negative controls and the gate |
| `tests/` | Unit, data, token, script and repository tests, and their fixed fixtures |
| `docs/` | The plan, the decisions, the data contract, the glossary of rule ids, the threat model and the delivery records |

## Licence

Code and data are licensed under either of [Apache-2.0](LICENSE-APACHE) or [MIT](LICENSE-MIT), at your option. Quoted evidence, third-party names and the lloydbriantech brand are not covered; see [LICENSE](LICENSE).

Security issues: see [SECURITY.md](SECURITY.md).
