# ADR-003: Publish a connection only with a page that states it, and keep the timeline as checked data files

**Status:** Accepted
**Date:** 2026-12-01 (America/New_York)
**Decider:** lloydbriantech (the operator), approving the revised build plan (`docs/build/PLAN.md`, decisions D6, D7 and the thread contract T1 to T12)

## Context

**D-40, the evidence rule.** A lineage connection is published only with a fetched page that explicitly states the relationship. The 18 rejected connections stay rejected unless new evidence is found and approved.

**The seed data** (hand-off `reference/data/`):
- 197 milestones in 15 categories, from 95 organizations;
- 125 connections: 107 verified and 18 rejected.

The 107 evidence notes are paraphrases, not verbatim quotes. Seven websites behind verified evidence are not among the websites the cards link to.

**The lineage thread** (design addendum, T1 to T12):
- draws chains of 3 to 4 milestones built from verified connections only;
- the screenshots use `?chain=38`, so the chain list must come out in the reference implementation's exact order (`lineage-hero.js`). In that order, no. 38 is Transformer → GPT-2 → GPT-3 → InstructGPT / RLHF, the chain shown without JavaScript;
- the order comes from the order of the connections in the data.

**The hub** reads a pinned ai-timeline data release for its own thread (T12).

## Decision

1. **The data lives in `data/` as JSON**, checked by zod schemas in CI:
   - `milestones.json`, `connections.json`, `taxonomy.json` and `sources.json` (the allow-list);
   - `published-ids.json`: append-only; a published `/m/<slug>/` never disappears;
   - `generated/chains.json` and `generated/figures.json`: never hand-edited; a `--check` run fails on any difference.
2. **A milestone's slug is fixed** when it is first published. Renaming a milestone keeps its slug.
3. **The evidence rule as code.** Each rule has a named test and a negative control that must make it fail (`npm run controls`):
   - **EV-1:** only verified connections reach any page, the thread or the chains.
   - **EV-2:** a verified connection has an https link on an allowed website, a note, and a check date that is not in the future.
   - **EV-3:** both milestones exist; the source is not later than the target; there are no self-links, duplicates or two-way pairs.
   - **EV-4:** the 18 rejected connections stay rejected. One becomes verified only with a reinstatement entry and new evidence dated after its rejection, approved in a reviewed PR. CI compares against `main` and a fixed list of the 18.
   - **EV-5:** a new or changed connection needs a verbatim quote that names the earlier milestone (or an alias), the fetched page's SHA-256, and a method other than `design-phase`.
   - **EV-6:** every chain and background-thread connection is verified, and `defaultChain` is one of the generated chains.
   - **EV-7:** every thread, panel row, "Source ↗" link and thread path on a built page is verified.
   - **EV-8:** the figures line is computed from the data.
4. **The 107 seed connections are published as `method: design-phase`** (D6). The daily check (ADR-004) adds verbatim quotes over time. A connection whose page no longer states the link goes to "needs a human" in the content PR; it is never dropped silently.
5. **The allow-list is the card websites plus the evidence websites, 109 hosts** (D7). Each host records why it is listed.
6. **The thread's chains are built at build time** with the reference algorithm, unchanged:
   - verified connections only;
   - 3 to 4 milestones, following connections forward and spanning at least 3 years;
   - at most 5 background branches;
   - sources taken in UTF-16 code-unit order, and connections followed in file order.

   `connections.json` keeps the seed's order, and new connections are only ever appended. Each generated chain also records the id of every connection it draws. A golden test holds the list to the reference's 44 chains, in order.
7. **`taxonomy.defaultChain`** is Transformer → GPT-2 → GPT-3 → InstructGPT / RLHF.
   - The build fails if it is not a generated chain.
   - If the data holds no verified chain at all, the build fails; the site never shows a chain it cannot source.
8. **The data release for the hub** is a git tag. It contains:
   - the milestones (slug, name, year);
   - the verified connections;
   - `generated/chains.json`.

   Its contract is `docs/data-contract.md`.

## Alternatives considered

1. **Keep the design-phase Python tools and the workbook outside the repository.** Turned down: CI could not enforce the rule, and the public repository must not carry the workbook.
2. **Publish every connection, with a confidence score.** Turned down: it breaks D-40, and a reader cannot tell a sourced link from a guess.
3. **Delete the rejected connections.** Turned down: a later daily run would propose them again, without the reason they were rejected.
4. **Require verbatim quotes for all 107 connections before launch.** Turned down by the operator (D6): it is slow, and some sites block automated requests. The daily check fills in the quotes over time instead.
5. **Let the client build the chains, as the reference page does.** Turned down by T12: the client only picks and draws, and the hub and this site must draw from the same list.

## Consequences

- **Easier:**
  - every published connection can be traced to a page;
  - the hub and this site draw the same chains;
  - a mistake in the data fails CI before it reaches a page.
- **Harder:**
  - every data change is a reviewed PR;
  - reordering `connections.json` is forbidden, because it would renumber the chains;
  - quotes are third-party text, kept short and attributed.
- **Shifts:**
  - trust in a connection moves from the person who added it to the page it quotes;
  - the 107 seed connections carry a weaker method label until their quotes are backfilled.

## Cost implications

- **Time:** each data change takes a PR review; the daily check prepares the evidence.
- **Complexity:** schemas, eight evidence rules with negative controls, a chain builder with a golden test, and a published data contract.
- **Future flexibility:** new fields can be added to the schemas; renumbering the chains needs a new ADR, because the hub and the parity tests depend on the order.
- **Money:** no direct cost.
