# Glossary

The ids used across this repository's code, tests and documents. A test's name starts with the rule it proves, so `node --test --test-name-pattern='^EV-4' 'tests/**/*.test.ts'` runs that rule's tests. `npm run controls -- --list` lists the negative control that breaks each rule on purpose.

## Rule ids

| Ids | What they cover | Where the rules are | Where they are tested |
|---|---|---|---|
| DATA-0 | Each data file matches its schema; the design-phase seed is present; the test oracles are unchanged | `src/lib/schema.ts` | `tests/unit/schema.test.ts`, `tests/data/data.test.ts` |
| DATA-1 to DATA-6 | Data integrity: unique slugs and names, a known taxonomy, allowed links, published pages that never disappear, a consistent taxonomy, an allow-list without repeats | `src/lib/integrity.ts` | `tests/unit/integrity.test.ts`, `tests/data/data.test.ts` |
| EV-1 to EV-8 | The evidence rule (ADR-003): what may be published, and on what evidence | `src/lib/evidence.ts`, `src/lib/figures.ts`; listed in `docs/data-contract.md` | `tests/unit/evidence.test.ts`, `tests/data/data.test.ts` |
| CC-1 to CC-4 | The daily content check's contract (ADR-004). CC-4, "only appended to", applies from Phase 1; CC-1 to CC-3 come with the check in Phase 4 | `src/lib/append-only.ts`, `scripts/data/check-append-only.ts` | `tests/unit/integrity.test.ts`, `tests/scripts/scripts.test.ts` |
| T1 to T12 | The lineage thread's contract, from the design hand-off (`docs/build/PLAN.md` section 6) | `src/lib/chains.ts` | `tests/unit/chains.test.ts`, `tests/data/data.test.ts`; browser tests from Phase 2 |
| TOK-1 | The family token values equal the approved design | `packages/tokens/tokens.css` | `tests/tokens/tokens.test.ts` |
| TOK-2 | Every text and UI colour pair meets WCAG 2.2 AA in both themes (ADR-005, ADR-006) | `packages/tokens/pairs.tsv`, `src/lib/contrast.ts` | `tests/tokens/tokens.test.ts` |
| TOK-3 | The token drift check: fails on a changed value, UNMEASURED while off | `packages/tokens/check-drift.mjs` | `tests/tokens/drift.test.ts` |
| HYG-0 to HYG-5 | The public repository holds no personal data, secrets, workbook, screenshots or `tmp/` files | `.gitignore` | `tests/repo/hygiene.test.ts` |
| LIC-1 | The licence is MIT OR Apache-2.0, with both texts present | `LICENSE`, `package.json` | `tests/repo/hygiene.test.ts` |
| WF-1 to WF-5 | CI workflows: read-only permissions, no privileged pull-request trigger, actions pinned to SHAs, no secrets, no `${{ }}` inside a script | `.github/workflows/` | `tests/repo/hygiene.test.ts` |
| SCRIPT-1 to SCRIPT-7 | Script behaviour: help and refusals, dry runs that write nothing, never overwriting, the append-only check, an interrupted controls run that cleans up, and the reference script kept inside its context | `scripts/` | `tests/scripts/scripts.test.ts` |
| GATE-1 | A gate step that is switched off is UNMEASURED, never PASS | `scripts/lib/gate-state.ts` | `tests/unit/small.test.ts` |
| CTRL-1 | A negative control is proven only when its named test is reported failing (ADR-008) | `scripts/lib/control-outcome.ts` | `tests/unit/small.test.ts` |

Some tests carry a decision id instead of a rule id: `dates` (D14) and `placeholders` (D16), in `tests/unit/small.test.ts`.

## Decision and item ids

| Ids | Meaning | Where |
|---|---|---|
| ADR-001 onward | Architecture decision records | `docs/decisions/` (index: `INDEX.md`) |
| D0 onward | The operator's decisions on the plan, in order | `docs/build/PLAN.md` section 9; each is also recorded in `docs/delivery/working-memory.md` |
| D-nn (with a hyphen, such as D-08 or D-40) | Items of the design hand-off package, which the ADRs cite | the gitignored design package, `tmp/handoff-lloydbriantech-cloud/` |
| O1 onward (such as O5, the licence) | Open items of the design hand-off | the design package; each one this repository closes is named in an ADR |
| Q1 to Q4 | The four contrast questions of decision D21 | ADR-006 |
| 5.1 to 9.x | Acceptance criteria, numbered by the plan's sections (5 is Phase 1) | `docs/build/PLAN.md` section 10; each phase's record is in `docs/delivery/acceptance/`, and test names cite the criterion they prove |
| EP-n, TH-n | Entry points and threats | `docs/security/THREAT-MODEL.md` |

## Words

| Word | Meaning |
|---|---|
| milestone | One event on the timeline, with its own page at `/m/<slug>/` |
| connection | A sourced link from an earlier milestone to a later one; published only when a page states it (ADR-003) |
| chain | A path of 3 or 4 milestones along verified connections, drawn by the lineage thread; live or retired (ADR-007) |
| design phase | The work that produced the approved design and its data, before this repository |
| negative control | A deliberate break of one rule, in a throwaway copy, that must make a named test fail |
