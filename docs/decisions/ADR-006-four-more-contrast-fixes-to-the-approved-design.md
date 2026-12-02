# ADR-006: Fix four more contrast failures of the approved design

**Status:** Accepted
**Date:** 2026-12-01 (America/New_York)
**Decider:** lloydbriantech (the operator): choices Q1 to Q4 of 2026-12-01, made from a side-by-side sheet of the approved and proposed colours (decision D21 in `docs/build/PLAN.md`)

## Context

This ADR amends ADR-005: Copy the family tokens from the approved design, and keep the drift check off until the showcase publishes them.

ADR-005 found one contrast failure in the approved design, the "AI Dev & Coding Tools" lane label (D11). The contrast test (TOK-2) then checked every text and UI pair in `packages/tokens/pairs.tsv`, for every lane, tier and era, in both themes: 345 pairs. With the design's values, 30 of them fall below WCAG 2.2 AA:
- the "N milestones" count line in four lane labels, drawn at 80% opacity: 3.47 to 4.12:1, in both themes (8 pairs);
- the date line on cards, at 80% opacity: 3.83 to 4.25:1 (3 pairs);
- lineage-panel badges in the light theme, whose text is the badge colour at 80% mixed with black: 3.15 to 4.18:1 (3 pairs);
- "Not yet linked" cards in Influence mode in the light theme, at 70%: 4.07 to 4.33:1, on all 15 lanes (15 pairs);
- the Story bar's focus outline and progress bar in the dark theme. The bar is drawn in the ink colour, which is light in that theme, and the dark theme's amber measures 1.72:1 on it, where a UI part needs 3:1 (1 pair).

Acceptance criterion 6.7 requires text contrast of at least 4.5:1 in every view and state.

## Decision

1. **Q1.** The lane-label count line and the card date line are drawn at full strength: white on lane labels and on dark-theme cards, and the card's text colour on light-theme cards.
2. **Q2.** Lineage-panel badge text in the light theme is the badge colour at 64% mixed with black, for every badge.
3. **Q3.** Influence-mode card text in the light theme is the tier colour at 65% mixed with black, for every tier.
4. **Q4.** The Story bar's focus outline and progress bar use a new app token, `--app-story-now`: the other theme's `--lbt-now` amber. That is #F0A94A in the light theme (9.21:1 on the dark bar) and #8A5A00 in the dark theme (5.09:1 on the light bar).
5. `packages/tokens/pairs.tsv` carries these values, each row marked "operator 2026-12-01". TOK-2 passes for all 345 pairs, and its negative control shows the test fails when a pair falls short. The family tokens in `tokens.css` do not change, so TOK-1 still equals the reference.
6. The parity record (Phase 2) lists these four differences beside D11.

## Alternatives considered

1. **Keep the design's values under an accessibility waiver.** Turned down by the operator for each of the four. The text is small (11.5 to 13.5 px) and must meet 4.5:1, and a focus outline must be visible.
2. **Change only the failing badges and tiers**, for example 64% for the three failing badges only and 65% for "Not yet linked" only. Turned down: one kind of element would have two formulas in the CSS.
3. **For the Story bar, change only the dark theme.** Turned down: the light theme's 3.12:1 passes only just, and swapping in both keeps the amber equally readable in both themes.
4. **Change the family tokens** (`--lbt-now`, `--lbt-ink`). Turned down: they are the family's values (ADR-005), and changing them here would drift from the showcase.

## Consequences

- **Easier:**
  - every pair in `pairs.tsv` passes;
  - the Phase 2 browser contrast checks (criterion 6.7) start from colours that pass.
- **Harder:**
  - five places now differ from the approved screenshots (D11 and these four), and the parity sign-off (D9) has to accept them;
  - the count and date lines are slightly brighter, and the badge and Influence text slightly darker, than on the screenshots.
- **Shifts:** the Story bar's amber is now an app token instead of the family's `--lbt-now`. If the showcase later changes `--lbt-now`, the drift check flags the family token, but `--app-story-now` must be updated by hand.

## Cost implications

- **Time:** done in Phase 1 (seven rows of `pairs.tsv` and one app token); the Phase 2 CSS uses the same mixes.
- **Complexity:** one more app token.
- **Future flexibility:** a later design change to these elements is checked by the same test.
- **Money:** no direct cost.
