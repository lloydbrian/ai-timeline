# Working memory

The decisions and patterns this repository keeps, for every session. This file is only appended to (ascent-session, SES-S3): a decision that changes gets a new dated entry that says what it replaces. Entries cite the plan (`docs/build/PLAN.md`, decision numbers D0 to D20) or an ADR.

## Decisions

- 2026-12-01: The build does not wait for the showcase's W1; light and dark tokens come from the approved design, and the token drift check stays off until the showcase publishes (see ADR-005).
- 2026-12-01: The design addendum's order of truth governs all UI: decisions, then the approved screenshots, then the spec and tokens, then the reference pages, then the prototype (behaviour only) (see ADR-001).
- 2026-12-01: D0: browser-automation logs are kept out of git (`.playwright-mcp/` is ignored); a stray log was moved into `tmp/`.
- 2026-12-01: D1: phases 1 to 4 deliver W5 to W8; each starts only on "Proceed with Phase N"; the operator (`lloydbrian`) is the only acceptor.
- 2026-12-01: D2: code and data are licensed MIT OR Apache-2.0; quoted evidence, third-party names and the brand are not covered; this closes O5 (see ADR-001).
- 2026-12-01: D3: `.ascent/contract.yml` is the only contract; there is no `.delivery-loop.yml`.
- 2026-12-01: D4: the board stays Svelte, rendered at build time and made interactive by a bundled script with no `client:*` island; Phase 2 starts with a three-engine spike under the production headers (see ADR-001).
- 2026-12-01: D5: TypeScript 6.0.3, because the Astro and Svelte check tools accept only 5 or 6 (see ADR-001).
- 2026-12-01: D6: the 107 seed connections are published as `design-phase`; the daily check backfills verbatim quotes (see ADR-003).
- 2026-12-01: D7: the allow-list is the card websites plus the evidence websites, 109 hosts (see ADR-003).
- 2026-12-01: D8: this repository ports the 22 design checks that test its own pages; the 19 hub and Applied AI checks belong to the showcase.
- 2026-12-01: D9: visual parity is gated on element geometry and computed style, with side-by-side images the operator signs off; reference PNGs are never committed (see ADR-001).
- 2026-12-01: D10: the card tooltip also opens on keyboard focus and closes with Esc; the missing tooltip-and-focus screenshot is captured from the reference page for the operator's approval (see ADR-001).
- 2026-12-01: D11: only the "AI Dev & Coding Tools" lane label background is darkened, to reach 4.5:1 (see ADR-005).
- 2026-12-01: D12: `?chain=<n>` accepts only a whole number 0 or above; anything else picks a random chain (see ADR-001).
- 2026-12-01: D13: pages carry their default theme in the HTML; the theme button stays hidden until its script runs (see ADR-001).
- 2026-12-01: D14: in "New lately", a year-only date sorts after the dated milestones of its year (see ADR-001).
- 2026-12-01: D15: every page of this site opens dark, including the 404 and privacy pages (see ADR-001).
- 2026-12-01: D16: the privacy contact is supplied at deploy time and never committed; a release check blocks placeholders (see ADR-002).
- 2026-12-01: D17: new dependencies approved: svelte, @astrojs/svelte and svelte-check (Phase 2), the Anthropic SDK and its Bedrock SDK (Phase 4), each pinned to the newest release at least 14 days old.
- 2026-12-01: D18: CloudFront logs are kept 90 days; this closes O4 (see ADR-002).
- 2026-12-01: D19: the content check uses OIDC to a one-model role, secure by design, with run, fetch, candidate and token rate limits (see ADR-004).
- 2026-12-01: D20: once the showcase publishes its token file at a stable public URL, the drift check compares names and values by SHA-256 (see ADR-005).
- 2026-12-01: The operator sees every draft page visually (screenshots in both themes and a local preview) before approving it.
- 2026-12-01: The build stamp is served at `/-/health` (the family's health-endpoint convention) instead of `version.json`.
- 2026-12-01: ADR-001 to ADR-005 accepted by the operator, as written: licence holder "lloydbriantech"; build stamp at `/-/health`; enterprise maturity with the two ADR-002 waivers; content-check budget $1 a month, alerting at 80% (see ADR-001 to ADR-005).
- 2026-12-01: D21: four contrast fixes to the approved design, chosen by the operator from a side-by-side sheet: the lane-label count line and the card date line at full strength instead of 80% opacity; lineage-panel badge text at 64% colour mixed with black (was 80%), for every badge; Influence-mode card text at 65% (was 70%), for every tier; the Story bar's focus outline and progress bar in the other theme's amber (`--app-story-now`). Every contrast pair then meets WCAG 2.2 AA (see `packages/tokens/pairs.tsv`, ADR-006).
- 2026-12-01: D22: @types/node 22.20.5 approved as a dev dependency (MIT, DefinitelyTyped; brings undici-types 6.21.0, MIT), so the type check covers scripts and tests too. Astro stays at the approved 7.4.11 (7.4.12 has no security fix).
- 2026-12-01: Local evidence runs on Node 22 (the pinned major, as in CI) as well as the machine's Node 26.
- 2026-12-01: ADR-006 accepted by the operator as written ("Write it as shown").
- 2026-12-02: D23: chain numbers are append-only. The 44 design chains keep their numbers and reference order; a new chain takes the next number; a chain that loses a connection is retired and its number is never reused (amends ADR-003; see ADR-007).
- 2026-12-02: D24: a threat model of the Phase 1 surfaces is written now (`docs/security/THREAT-MODEL.md`) and extended at each phase.
- 2026-12-02: D25: the named negative-control harness replaces a mutation-testing tool, and the load test is deferred to Phase 3, run by the operator against the deployed site (waiver ADR-008).
- 2026-12-02: D26: the contract gains security, quality and decision-constraint sections, and its inaccurate lines are corrected, as the Phase 1 reviewers proposed.
- 2026-12-02: ADR-007 and ADR-008 accepted by the operator as written ("Write it as shown").
- 2026-12-02: The hub's data release is the generated file `data/generated/release.json`: every milestone and the verified connections only (EV-1, ADR-003).

## Patterns adopted

- Every rule has a named test and a negative control that is seen failing (`npm run controls`).
- Operator steps go in runbooks labelled C (Claude, read-only) and O (operator); Claude never runs git writes, deploys or AWS writes.

## Patterns rejected

- Inline `<script>` or `<style>`, and `style` attributes: the strict Content Security Policy forbids them (see ADR-001).
