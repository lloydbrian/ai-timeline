# ADR-007: Number the lineage chains append-only

**Status:** Accepted
**Date:** 2026-12-02 (America/New_York)
**Decider:** lloydbriantech (the operator): "Append-only numbers", 2026-12-02 (decision D23 in `docs/build/PLAN.md`)

## Context

This ADR amends ADR-003: Publish a connection only with a page that states it, and keep the timeline as checked data files.

ADR-003 builds the thread's chains at build time with the approved design's algorithm and numbers them in the order the algorithm finds them: depth-first from each milestone that has a verified connection, taking those milestones in UTF-16 order of their names. The number is public. `/?chain=38` links to a chain, and the approved screenshots and the contract show chain 38 (Transformer > GPT-2 > GPT-3 > InstructGPT / RLHF) as the default.

The Phase 1 review (finding C1) showed that ordinary data changes renumber the chains:
- appending a verified connection whose source sorts before chain 38's milestones inserts new chains ahead of it;
- rejecting a connection removes chains, and every later chain moves up.

The daily content check (ADR-004) appends connections, so a shared link would come to show a different chain without anyone deciding it. ADR-003 says renumbering needs a new ADR, yet the data's normal growth would cause it. Nothing would fail: the golden test held the builder to the reference's 44 chains on the frozen design-phase graph only.

## Decision

1. **Chain numbers are append-only.** `data/generated/chains.json` is the register of every number given out. The generator reads its previous version and carries every number forward (`numberChains` in `src/lib/chains.ts`).
2. **The 44 design-phase chains keep their numbers**, in the reference's order, and no. 38 stays the default chain.
3. **A new chain takes the next number.** Chains found in the same build are numbered in the builder's order.
4. **A lost chain is retired, never renumbered.** When a chain is no longer built (a connection was rejected, or a milestone's year changed), its entry stays, with its milestones and the status `retired`, and the thread never draws it. Its number is never given to another chain. If the same chain is built again later, it gets its old number back.
5. **A chain is identified by its milestones, in order.** Its connection ids follow from them.
6. **The checks:**
   - test T12 numbers holds the numbering rules;
   - CI compares each pull request with its base branch, and each push to main with the commit before it. A number that comes to name other milestones, or is dropped, fails (CC-4 chains, `scripts/data/check-append-only.ts`);
   - T2 live holds the register's first 44 numbers to the reference's chains;
   - EV-6 requires the default chain to be a live chain.
7. **What stays the same:** the algorithm, the evidence rule and the shape of a chain (ADR-003).

## Alternatives considered

1. **Keep build-order numbers, stable within one data release.** Turned down: a link shared today would show another chain after the next content check, and the screenshots' no. 38 would move.
2. **Name chains by their milestones in the URL** (`?chain=transformer--gpt-2--gpt-3--instructgpt-rlhf`). Turned down: the links are long, they differ from the approved design's `?chain=N`, and a chain that disappears still needs a rule.
3. **Number chains by a hash of their milestones.** Turned down: the numbers would be neither small nor ordered, and two chains could collide.

## Consequences

- **Easier:**
  - a chain number means the same chain for good;
  - links and the default chain stay stable as the data grows;
  - CI catches a renumbering before it is merged.
- **Harder:**
  - `chains.json` cannot be rebuilt from the data alone: it is generated from the data and from its own previous version, and the first numbering is the reference's;
  - retired entries accumulate (3 or 4 slugs each).
- **Shifts:**
  - "Another path" (T4) picks among live chains only;
  - a link to a retired number is a known number with no chain to draw, and the page must handle it. Phase 2 decides how.

## Cost implications

- **Time:** done in Phase 1 (one function, the register's schema, and tests with negative controls for each rule).
- **Complexity:** the generator reads its previous output; one more append-only rule in CI.
- **Future flexibility:** renumbering stays possible, through a new ADR that resets the register.
- **Money:** no direct cost.
