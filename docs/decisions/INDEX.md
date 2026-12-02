# Architecture decision records

ADRs use the ASCENT format: Context, Decision, Alternatives considered, Consequences, Cost implications. An accepted ADR's body never changes: a changed decision is a new ADR that supersedes it, and an added or narrowed one is a new ADR that amends it, as noted in the rows below. The full plan the decisions come from is `docs/build/PLAN.md`.

| ADR | Decision | Status | Date |
|---|---|---|---|
| [ADR-001](ADR-001-public-astro-site-with-one-svelte-board.md) | A public repository with a static Astro site, one Svelte board rendered at build time, and a page per view and per milestone | Accepted | 2026-12-01 |
| [ADR-002](ADR-002-own-cloudfront-site-on-the-free-plan-without-beta.md) | Host the site on its own CloudFront distribution on the Free flat-rate plan, with no beta environment, deployed by the operator | Accepted | 2026-12-01 |
| [ADR-003](ADR-003-evidence-rule-and-data-model.md) | Publish a connection only with a page that states it, and keep the timeline as checked data files (amended by ADR-007) | Accepted | 2026-12-01 |
| [ADR-004](ADR-004-daily-content-check-with-bedrock-and-rate-limits.md) | Run a daily content check in GitHub Actions, with Claude Haiku 5.5 on Bedrock through OIDC, rate-limited and secure by design, proposing one rolling PR | Accepted | 2026-12-01 |
| [ADR-005](ADR-005-tokens-copied-from-the-approved-design-drift-check-off.md) | Copy the family tokens from the approved design, and keep the drift check off until the showcase publishes them (amended by ADR-006) | Accepted | 2026-12-01 |
| [ADR-006](ADR-006-four-more-contrast-fixes-to-the-approved-design.md) | Fix four more contrast failures of the approved design (amends ADR-005) | Accepted | 2026-12-01 |
| [ADR-007](ADR-007-number-the-lineage-chains-append-only.md) | Number the lineage chains append-only (amends ADR-003) | Accepted | 2026-12-02 |
| [ADR-008](ADR-008-named-negative-controls-instead-of-a-mutation-tool.md) | Use named negative controls instead of a mutation tool, and load-test in Phase 3 | Accepted | 2026-12-02 |

## Notes

- **ADR-005, where the lane and era colours live.** ADR-005 places the app's colours in `packages/tokens/app.css`. The lane and era colours are kept in `data/taxonomy.json` instead and generated into `packages/tokens/generated/lanes.css` (`docs/data-contract.md`), so each colour has one source. The token values ADR-005 decides are unchanged.
