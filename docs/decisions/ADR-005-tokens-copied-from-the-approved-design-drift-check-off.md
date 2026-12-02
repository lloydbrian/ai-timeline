# ADR-005: Copy the family tokens from the approved design, and keep the drift check off until the showcase publishes them

**Status:** Accepted
**Date:** 2026-12-01 (America/New_York)
**Decider:** lloydbriantech (the operator): the instruction of 2026-12-01 not to wait for the showcase's W1, and the revised build plan (`docs/build/PLAN.md`, decisions D11 and D20)

## Context

**D-34:** ai-timeline uses a copy of the showcase's tokens, with a drift check that fails the build when the copy is out of step.

**Where the tokens come from.**
- The showcase has not yet published its light and dark tokens (its workstream W1).
- On 2026-12-01 the operator decided that this repository does not wait. Tokens come from the approved design, and the drift check stays off until the showcase publishes them.
- The design addendum gives the values in `reference/design/tokens.css`: 18 tokens per theme, named `--lbt-*`. They equal `03-DESIGN-SPEC.md` §2, checked value by value on 2026-12-01.
- The same file carries the family's shared rules for the shell, band, caption, cards and footer.

**What the tokens leave out.** The timeline needs colours the family tokens do not cover:
- 15 lane colours and 6 era colours;
- ancestry blue and legacy teal, the Influence tiers, and the "✓ Verified" green.

**One contrast failure.** In the approved design, white text on the "AI Dev & Coding Tools" lane label measures 3.74:1, below WCAG 2.2 AA's 4.5:1.

**A repository mismatch.** The showcase is private and this repository is public, so a public CI job cannot read the showcase's files without a stored credential.

## Decision

1. **`packages/tokens/tokens.css` holds the `--lbt-*` light and dark values exactly as `reference/design/tokens.css`.** A header comment records the reference file's SHA-256. A test checks all 36 values.
2. **`packages/tokens/family.css` holds the shared rules** for the shell, band, thread, caption, cards and footer, ported from the same file, with no inline styles.
3. **The timeline's own colours** sit in a separate app token file, with the reference values:
   - lanes, eras, ancestry, legacy, the Influence tiers and "Verified".

   Every text and UI pair is listed in `packages/tokens/pairs.tsv` and tested in both themes: at least 4.5:1 for text and 3:1 for UI parts.
4. **One approved difference from the design (D11).** Only the "AI Dev & Coding Tools" lane label background is darkened, to the lightest shade of its lane colour that reaches 4.5:1 with white text. The test computes it. The lane colour on cards stays as designed, and the parity record notes the change.
5. **The favicon** (`reference/design/favicon.svg`) is copied the same way.
6. **The drift checker is built and tested now, but switched off.**
   - `packages/tokens/check-drift.mjs` is tested against fixtures, with a negative control: a changed value must fail.
   - `packages/tokens/drift.json` holds `{"enabled": false}`, and the live comparison reports **UNMEASURED**, never "passed".
7. **Once the showcase publishes,** it serves its token file at a stable public URL. The check compares this copy's names and values against that file's SHA-256, with no credential (D20). Switching the check on takes a new ADR, which names the URL.

## Alternatives considered

1. **Wait for the showcase's W1.** Turned down by the operator: it would block W5 to W8.
2. **Read the tokens from the private showcase in CI.** Turned down: the public repository's CI would need a stored credential for a private repository.
3. **The showcase's CI checks this repository's public copy instead.** Turned down as the main check: it moves the gate out of this repository, so a drift here would not fail this build. It remains possible as a second check.
4. **Keep the design's 3.74:1 lane label, under an accessibility waiver.** Turned down by the operator (D11): the label is 13.5 px text and must meet 4.5:1.
5. **Dark text on that one label.** Turned down: it would be the only lane label with dark text.

## Consequences

- **Easier:**
  - the build starts now, against values that equal the approved design;
  - the family's `--lbt-` prefix keeps these tokens apart from the showcase's existing `--band` token.
- **Harder:**
  - until the showcase publishes, a change on the showcase side goes unnoticed here, and the live drift result is UNMEASURED;
  - one lane label differs from the approved screenshots.
- **Shifts:** the source of truth for the family's colours moves to the showcase once it publishes. This copy then follows it, through the drift check.

## Cost implications

- **Time:** a value test, a contrast test and a drift checker with fixtures now; a short ADR to switch the check on later.
- **Complexity:** three token files (family values, family rules, app colours) and one pairs list.
- **Future flexibility:** switching on, or changing the source URL, needs only a new ADR and a changed `drift.json`.
- **Money:** no direct cost.
